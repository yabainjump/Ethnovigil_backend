import { createHash } from 'node:crypto';
import {
  BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger,
  NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { appEnvironment } from '../config/environment.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { returnedRow } from '../database/returning.js';
import { PrivatePhotoStorageService } from '../photos/private-photo-storage.service.js';
import { AiQuotaService } from './ai-quota.service.js';
import { AiProviderError, AnthropicProvider, OpenRouterProvider, type AiProvider } from './ai-provider.js';
import { ImageCleaningError, MAX_IMAGE_BYTES, cleanImageForModel } from './ai-photo-image.js';
import {
  MAX_CANDIDATES, PHOTO_SYSTEM_PROMPT, PHOTO_USER_PROMPT, PHOTO_WARNING, parsePhotoAnswer,
} from './ai-photo.prompt.js';

/**
 * J11 (ADR-0035) : identification assistée par photographie.
 *
 * C'est le premier chemin par lequel une donnée de terrain sort du serveur, et il est volontairement étroit. Ce
 * service lit trois tables d'enquête — la photo, son observation, l'enquête qui la porte — mais n'en lit que ce
 * qu'il faut pour **décider s'il a le droit d'envoyer** : la clé du fichier, son empreinte, le type de vue, l'état
 * du transfert, l'accord du répondant et le propriétaire de l'enquête. Aucun champ rempli par un enquêteur ou dicté
 * par un répondant n'entre ici, pas même la légende de la photo, et `ai-whitelist.spec.ts` relit ce fichier pour
 * s'en assurer.
 *
 * Ce qui part, et c'est tout : les pixels nettoyés par `cleanImageForModel`, et le texte fixe de
 * `ai-photo.prompt.ts`. Ce qui revient n'est jamais une identification : c'est une liste de pistes qu'un humain
 * reprend, ou laisse (points 2 et 15).
 */

/**
 * Les vues botaniques que l'ADR énumère au point 1 : « plante entière, feuille, fleur, fruit, écorce ». La colonne
 * `botanical_photos.type` connaît aussi `root` et `other` ; aucun des deux n'est ici. `other` est exclu sans
 * hésiter — une photo « autre » peut montrer n'importe quoi, y compris des personnes, ce que cet ADR cherche
 * précisément à éviter. `root` est exclu parce que l'ADR ne le nomme pas, et qu'ajouter une vue à une décision
 * approuvée n'est pas à la main de ce fichier : la question est posée, et cette ligne changera si la réponse est
 * oui. Une racine photographiée est pourtant aussi botanique qu'une écorce.
 */
export const BOTANICAL_VIEWS = ['whole-plant', 'leaf', 'flower', 'fruit', 'bark'] as const;

/** Un fichier déposé peut peser jusqu'à 12 Mio (table `botanical_photos`) ; au-delà, on ne le lit même pas. */
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;

interface PhotoSubject {
  objectKey: string;
  mimeType: string;
  size: number;
  sha256: string;
  type: string;
  observationId: string;
}

interface PhotoJob {
  id: string;
  photoId: string;
  observationId: string;
  requestedBy: string;
}

@Injectable()
export class AiPhotoService {
  private readonly logger = new Logger(AiPhotoService.name);
  /** Une analyse à la fois dans ce processus : l'appel est long, et une image coûte plus cher qu'un texte. */
  private running = false;

  constructor(
    private readonly db: DataSource,
    private readonly quota: AiQuotaService,
    private readonly storage: PrivatePhotoStorageService,
  ) {}

  /** Ce que l'écran a besoin de savoir pour proposer — ou taire — la fonction. */
  configuration() {
    const environment = appEnvironment();
    return {
      provider: environment.aiProvider,
      model: environment.aiModel,
      available: Boolean(this.apiKey()),
      maxCandidates: MAX_CANDIDATES,
      botanicalViews: [...BOTANICAL_VIEWS],
      /** L'avertissement du point 9 voyage avec la configuration : l'écran ne peut pas l'oublier. */
      warning: PHOTO_WARNING,
    };
  }

  async start(observationId: string, photoId: string, user: AuthenticatedUser) {
    if (!this.apiKey())
      throw new ServiceUnavailableException("L'identification assistée n'est pas configurée");
    const environment = appEnvironment();
    // Les droits, l'accord du répondant et le type de vue sont tranchés avant la mise en file : refuser plus tard
    // aurait déjà consommé un quota et laissé une ligne « échouée » pour une demande qui n'aurait pas dû exister.
    await this.readSubject(photoId, observationId, user);
    const id = await this.db.transaction(async (manager) => {
      const refusal = await this.quota.photoRefusalFor(manager, user.id);
      if (refusal) throw new HttpException(refusal, HttpStatus.TOO_MANY_REQUESTS);
      const rows = await manager.query<Array<{ id: string }>>(
        `INSERT INTO photo_identifications(photo_id, observation_id, provider, model, requested_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [photoId, observationId, environment.aiProvider, environment.aiModel, user.id],
      ).catch((error: unknown) => {
        if (String(error).includes('photo_identifications_active_idx'))
          throw new ConflictException('Une analyse est déjà en cours pour cette photo');
        throw error;
      });
      await manager.query(
        `INSERT INTO audit_events(actor_id, entity_type, entity_id, action)
         VALUES ($1, 'photo_identification', $2, 'requested')`,
        [user.id, rows[0].id],
      );
      return rows[0].id;
    });
    setImmediate(() => void this.drain());
    return { id, status: 'pending' as const };
  }

  /** Les analyses d'une observation, pour l'écran qui les montre. Les droits sont ceux de la photo elle-même. */
  async overview(observationId: string, user: AuthenticatedUser) {
    await this.requireObservation(observationId, user);
    const runs = await this.db.query<Array<Record<string, unknown>>>(
      `SELECT id, photo_id AS "photoId", status, provider, model, model_version AS "modelVersion",
              level, note, candidates, discarded_count AS "discardedCount", removed_metadata AS "removedMetadata",
              sent_bytes AS "sentBytes", safe_message AS "safeMessage", created_at AS "createdAt",
              finished_at AS "finishedAt"
         FROM photo_identifications WHERE observation_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [observationId],
    );
    return { ...this.configuration(), runs };
  }

  quotaFor(userId: string) {
    return this.quota.photoQuota(userId);
  }

  /**
   * L'observation, et le seul fait qui gouverne tout le reste : l'accord du répondant (point 14). Sans lui, la
   * fonction n'existe pas — ni ici, ni à l'écran.
   */
  private async requireObservation(observationId: string, user: AuthenticatedUser): Promise<void> {
    const rows = await this.db.query<Array<{ ownerId: string; consent: boolean }>>(
      `SELECT s.owner_id AS "ownerId", o.ai_photo_consent AS consent
         FROM observations o JOIN surveys s ON s.id = o.survey_id
        WHERE o.id = $1 AND o.deleted_at IS NULL`,
      [observationId],
    );
    if (!rows.length) throw new NotFoundException();
    if (user.role === 'collector' && rows[0].ownerId !== user.id)
      throw new ForbiddenException("Cette observation n'est pas accessible");
    if (!rows[0].consent)
      throw new ForbiddenException("Le répondant n'a pas accepté l'envoi des photographies de cette observation");
  }

  /**
   * La photo, et tout ce qui conditionne son envoi. La requête ne lit que des colonnes techniques et un accord :
   * ni légende, ni nom local, ni description, ni lieu. C'est la frontière de l'ADR-0035, écrite en SQL.
   */
  private async readSubject(
    photoId: string, observationId: string, user: AuthenticatedUser | null,
  ): Promise<PhotoSubject> {
    const rows = await this.db.query<Array<{
      objectKey: string | null; mimeType: string; size: string; sha256: string; type: string;
      transferStatus: string; deleted: boolean; consent: boolean; ownerId: string;
    }>>(
      `SELECT p.object_key AS "objectKey", p.mime_type AS "mimeType", p.size, p.sha256, p.type,
              p.transfer_status AS "transferStatus", (p.deleted_at IS NOT NULL) AS deleted,
              o.ai_photo_consent AS consent, s.owner_id AS "ownerId"
         FROM botanical_photos p
         JOIN observations o ON o.id = p.observation_id
         JOIN surveys s ON s.id = o.survey_id
        WHERE p.id = $1 AND p.observation_id = $2 AND o.deleted_at IS NULL`,
      [photoId, observationId],
    );
    if (!rows.length) throw new NotFoundException();
    const row = rows[0];
    if (user && user.role === 'collector' && row.ownerId !== user.id)
      throw new ForbiddenException("Cette photographie n'est pas accessible");
    // Point 14 : l'accord est vérifié à la demande **et** avant l'envoi. Entre les deux, il a pu être retiré.
    if (!row.consent)
      throw new ForbiddenException("Le répondant n'a pas accepté l'envoi des photographies de cette observation");
    if (!BOTANICAL_VIEWS.includes(row.type as (typeof BOTANICAL_VIEWS)[number]))
      throw new BadRequestException('photo_not_botanical_view');
    if (row.deleted || row.transferStatus !== 'uploaded' || !row.objectKey)
      throw new BadRequestException('photo_not_uploaded');
    return {
      objectKey: row.objectKey, mimeType: row.mimeType, size: Number(row.size), sha256: row.sha256,
      type: row.type, observationId,
    };
  }

  async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      let next = await this.claim();
      while (next) {
        await this.run(next);
        next = await this.claim();
      }
    } finally {
      this.running = false;
    }
  }

  /** Verrou en base, et compteur de tentatives : une analyse reprise deux fois doit se voir. */
  private async claim(): Promise<PhotoJob | null> {
    // `UPDATE ... RETURNING` rend la paire [lignes, nombre]. Voir `src/database/returning.ts`.
    return returnedRow<PhotoJob>(
      await this.db.query(
        `UPDATE photo_identifications SET status = 'running', started_at = now(), attempts = attempts + 1
          WHERE id = (SELECT id FROM photo_identifications WHERE status = 'pending'
                       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
          RETURNING id, photo_id AS "photoId", observation_id AS "observationId", requested_by AS "requestedBy"`,
      ),
    );
  }

  protected async run(job: PhotoJob): Promise<void> {
    try {
      // Les droits sont relus sans utilisateur : ici, c'est le serveur qui agit, et seul l'accord compte encore.
      const subject = await this.readSubject(job.photoId, job.observationId, null);
      const original = await this.storage.read(subject.objectKey, MAX_SOURCE_BYTES);
      if (createHash('sha256').update(original).digest('hex') !== subject.sha256)
        throw new ImageCleaningError('photo_integrity_failed');
      const clean = cleanImageForModel(original);

      // Ce qui part est consigné **avant** le départ : si l'appel échoue, on saura quand même ce qui a quitté la
      // machine, et avec quelles métadonnées en moins (point 10).
      await this.db.query(
        `UPDATE photo_identifications SET sent_sha256 = $2, sent_bytes = $3, removed_metadata = $4::jsonb
          WHERE id = $1`,
        [
          job.id, createHash('sha256').update(clean.bytes).digest('hex'), clean.bytes.length,
          JSON.stringify(clean.removed),
        ],
      );

      const answer = await this.provider().complete({
        system: PHOTO_SYSTEM_PROMPT,
        user: PHOTO_USER_PROMPT,
        maxOutputTokens: 2_000,
        image: { mediaType: clean.mediaType, base64: clean.bytes.toString('base64') },
      });
      const parsed = parsePhotoAnswer(answer.text);
      await this.db.query(
        `UPDATE photo_identifications SET status = 'completed', model_version = $2, response_id = $3,
                level = $4, note = $5, candidates = $6::jsonb, discarded_count = $7, finished_at = now()
          WHERE id = $1`,
        [
          job.id, answer.model, answer.responseId, parsed.level, parsed.note,
          JSON.stringify(parsed.candidates), parsed.discarded,
        ],
      );
      this.logger.log(
        `identification ${job.id}: ${parsed.level}, ${parsed.candidates.length} piste(s), ${parsed.discarded} écartée(s)`,
      );
    } catch (error) {
      const message = safeMessageFor(error);
      await this.db.query(
        "UPDATE photo_identifications SET status = 'failed', safe_message = $2, finished_at = now() WHERE id = $1",
        [job.id, message],
      );
      this.logger.warn(`identification ${job.id}: ${message}`);
    }
  }

  private apiKey(): string | undefined {
    const environment = appEnvironment();
    return environment.aiProvider === 'anthropic'
      ? environment.anthropicApiKey : environment.openrouterApiKey;
  }

  /** `protected` pour qu'un test puisse exécuter le flux complet sans appeler de fournisseur distant. */
  protected provider(): AiProvider {
    const environment = appEnvironment();
    const key = this.apiKey();
    if (!key) throw new AiProviderError("L'identification assistée n'est pas configurée");
    return environment.aiProvider === 'anthropic'
      ? new AnthropicProvider(key, environment.aiModel, environment.aiTimeoutMs)
      : new OpenRouterProvider(key, environment.aiModel, environment.aiTimeoutMs);
  }
}

/**
 * Le message que l'écran montrera. Il est écrit pour l'enquêteur devant sa plante, pas pour le journal : aucun code
 * technique, aucun chemin de fichier, aucune réponse de fournisseur recopiée.
 */
function safeMessageFor(error: unknown): string {
  if (error instanceof ImageCleaningError) {
    if (error.message.startsWith('metadata_remains:'))
      return 'Des métadonnées subsistaient après nettoyage : la photographie n’a pas été envoyée.';
    if (error.message === 'photo_integrity_failed')
      return 'Le fichier enregistré ne correspond plus à la photographie déclarée.';
    if (error.message === 'image_too_large')
      return `Cette photographie dépasse la taille envoyable (${Math.floor(MAX_IMAGE_BYTES / (1024 * 1024))} Mio).`;
    if (error.message === 'image_type_unsupported')
      return 'Seules les photographies JPEG et PNG peuvent être analysées.';
    return 'Cette photographie n’a pas pu être préparée pour l’envoi.';
  }
  if (error instanceof AiProviderError) return error.message;
  // Entre la mise en file et l'envoi, l'accord a pu être retiré ou la photo effacée. Le dire vaut mieux qu'un
  // « échec » muet, et c'est le cas que l'ADR tient le plus à rendre visible.
  if (error instanceof ForbiddenException)
    return 'L’accord nécessaire à l’envoi n’est plus donné pour cette observation.';
  if (error instanceof NotFoundException)
    return 'Cette photographie n’existe plus.';
  if (error instanceof BadRequestException)
    return 'Cette photographie ne peut plus être analysée : transfert incomplet, ou vue non botanique.';
  return "L'analyse de la photographie a échoué";
}
