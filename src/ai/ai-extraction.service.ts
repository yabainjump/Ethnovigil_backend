import { createHash } from 'node:crypto';
import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { appEnvironment } from '../config/environment.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { returnedRow } from '../database/returning.js';
import { AiQuotaService } from './ai-quota.service.js';
import {
  AiProviderError, AnthropicProvider, OpenRouterProvider, type AiProvider,
} from './ai-provider.js';
import {
  MAX_ABSTRACT_CHARS, MAX_PROPOSALS, SYSTEM_PROMPT, buildUserPrompt, parseProposals,
  type ExtractionInput, type ProposedAssertion,
} from './ai-extraction.prompt.js';

/**
 * J10 (ADR-0034) : extraction documentaire assistée.
 *
 * Le modèle propose, le réviseur tranche. Ce service ne sait écrire qu'une affirmation `pending` : il n'y a
 * aucun chemin, dans ce fichier, qui pose `verification_status = 'accepted'` (point 2 de l'ADR).
 *
 * Les lectures se limitent aux tables scientifiques publiques (point 3). Aucune table d'enquête n'y est nommée,
 * et `ai-whitelist.spec.ts` le vérifie en relisant le source.
 */
@Injectable()
export class AiExtractionService {
  private readonly logger = new Logger(AiExtractionService.name);
  /** Une exécution à la fois dans ce processus : l'appel distant est long et payant. */
  private running = false;

  constructor(private readonly db: DataSource, private readonly quota: AiQuotaService) {}

  /** L'état de la fonction, pour que l'écran sache quoi proposer. Sans utilisateur, le quota n'est pas compté. */
  configuration() {
    const environment = appEnvironment();
    return {
      provider: environment.aiProvider,
      model: environment.aiModel,
      available: Boolean(this.apiKey()),
      maxProposals: MAX_PROPOSALS,
      maxAbstractChars: MAX_ABSTRACT_CHARS,
    };
  }

  async start(speciesId: string, sourceId: string, user: AuthenticatedUser) {
    if (!this.apiKey())
      throw new ServiceUnavailableException("La couche d'aide documentaire n'est pas configurée");
    const environment = appEnvironment();
    const input = await this.readInput(speciesId, sourceId);
    const prompt = buildUserPrompt(input);
    // Quota, verrou et écriture dans la même transaction (point 9) : hors transaction, le verrou serait relâché
    // avant l'INSERT et deux demandes simultanées franchiraient la borne ensemble.
    const id = await this.db.transaction(async (manager) => {
      const refusal = await this.quota.refusalFor(manager, user.id);
      if (refusal) throw new HttpException(refusal, HttpStatus.TOO_MANY_REQUESTS);
      const rows = await manager.query<Array<{ id: string }>>(
        `INSERT INTO ai_extractions(species_id, source_id, provider, model, input_sha256, input_chars, requested_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          speciesId, sourceId, environment.aiProvider, environment.aiModel,
          createHash('sha256').update(prompt).digest('hex'), prompt.length, user.id,
        ],
      ).catch((error: unknown) => {
        if (String(error).includes('ai_extractions_active_idx'))
          throw new ConflictException('Une extraction est déjà en cours pour cette source');
        throw error;
      });
      await manager.query(
        "INSERT INTO audit_events(actor_id, entity_type, entity_id, action) VALUES ($1, 'ai_extraction', $2, 'requested')",
        [user.id, rows[0].id],
      );
      return rows[0].id;
    });
    // L'appel distant dure. La requête rend la main tout de suite, comme les moteurs J7 et J8 (point 9).
    setImmediate(() => void this.drain());
    return { id, status: 'pending' as const };
  }

  /** Exécutions récentes d'une espèce, et propositions encore à examiner. */
  async overview(speciesId: string) {
    const [runs, pending] = await Promise.all([
      this.db.query<Array<Record<string, unknown>>>(
        `SELECT e.id, e.status, e.provider, e.model, e.model_version AS "modelVersion", e.proposed_count AS "proposedCount",
                e.discarded_count AS "discardedCount", e.safe_message AS "safeMessage", e.created_at AS "createdAt",
                e.finished_at AS "finishedAt", s.title AS "sourceTitle", s.doi AS "sourceDoi"
           FROM ai_extractions e JOIN scientific_sources s ON s.id = e.source_id
          WHERE e.species_id = $1 ORDER BY e.created_at DESC LIMIT 20`,
        [speciesId],
      ),
      this.db.query<Array<Record<string, unknown>>>(
        `SELECT a.id, a.category, a.evidence_nature AS "evidenceNature", a.statement, a.plant_part AS "plantPart",
                a.preparation, a.administration_route AS "administrationRoute", a.reported_dose AS "reportedDose",
                a.reported_duration AS "reportedDuration", a.population, a.created_at AS "createdAt",
                x.quoted_passage AS "quotedPassage", e.model, e.model_version AS "modelVersion", e.provider,
                e.created_at AS "extractedAt", s.title AS "sourceTitle", s.doi AS "sourceDoi"
           FROM documentary_assertions a
           JOIN ai_extraction_assertions x ON x.assertion_id = a.id
           JOIN ai_extractions e ON e.id = x.extraction_id
           JOIN scientific_sources s ON s.id = e.source_id
          WHERE a.species_id = $1 AND a.verification_status = 'pending'
          ORDER BY a.created_at DESC LIMIT 200`,
        [speciesId],
      ),
    ]);
    return { ...this.configuration(), runs, pending };
  }

  /** Ce que l'écran affiche du quota de la personne connectée, pour qu'un refus ne soit pas une surprise. */
  quotaFor(userId: string) {
    return this.quota.quota(userId);
  }

  /**
   * Lit, et rien de plus, ce que l'ADR autorise à envoyer : l'espèce, ses synonymes, les métadonnées de la source
   * et son résumé autorisé. Une source sans résumé autorisé n'est pas extractible, et le dire est plus honnête
   * que d'aller chercher le texte ailleurs.
   */
  private async readInput(speciesId: string, sourceId: string): Promise<ExtractionInput> {
    const species = await this.db.query<Array<{ scientificName: string; validationStatus: string }>>(
      'SELECT scientific_name AS "scientificName", validation_status AS "validationStatus" FROM botanical_species WHERE id = $1',
      [speciesId],
    );
    if (!species.length) throw new NotFoundException();
    if (species[0].validationStatus !== 'validated')
      throw new BadRequestException('species_not_validated');
    const sources = await this.db.query<Array<{
      title: string; containerTitle: string; authors: unknown; publicationYear: number | null;
      doi: string | null; authorizedAbstract: string; reviewStatus: string;
    }>>(
      `SELECT title, container_title AS "containerTitle", authors, publication_year AS "publicationYear", doi,
              authorized_abstract AS "authorizedAbstract", review_status AS "reviewStatus"
         FROM scientific_sources WHERE id = $1`,
      [sourceId],
    );
    if (!sources.length) throw new NotFoundException();
    const source = sources[0];
    if (source.reviewStatus !== 'accepted') throw new BadRequestException('source_not_accepted');
    const abstract = source.authorizedAbstract.trim();
    if (abstract.length < 200) throw new BadRequestException('authorized_abstract_too_short');
    const synonyms = await this.db.query<Array<{ name: string }>>(
      'SELECT scientific_name AS name FROM species_synonyms WHERE species_id = $1 ORDER BY scientific_name LIMIT 20',
      [speciesId],
    );
    return {
      scientificName: species[0].scientificName,
      synonyms: synonyms.map((row) => row.name),
      sourceTitle: source.title,
      sourceContainer: source.containerTitle,
      sourceAuthors: readAuthors(source.authors),
      sourceYear: source.publicationYear,
      sourceDoi: source.doi ?? '',
      authorizedAbstract: abstract,
    };
  }

  /** Prend les extractions en attente, une par une, tant qu'il en reste. */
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

  /** Verrou en base : deux processus ne prennent jamais la même extraction. */
  private async claim(): Promise<{ id: string; speciesId: string; sourceId: string; requestedBy: string } | null> {
    // `UPDATE ... RETURNING` rend la paire [lignes, nombre] : lire `rows[0]` donnerait un tableau vide, toujours
    // vrai, et `drain()` tournerait sans fin sur une file vide. Voir `src/database/returning.ts`.
    return returnedRow<{ id: string; speciesId: string; sourceId: string; requestedBy: string }>(
      await this.db.query(
        `UPDATE ai_extractions SET status = 'running', started_at = now()
          WHERE id = (SELECT id FROM ai_extractions WHERE status = 'pending'
                       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
          RETURNING id, species_id AS "speciesId", source_id AS "sourceId", requested_by AS "requestedBy"`,
      ),
    );
  }

  protected async run(job: { id: string; speciesId: string; sourceId: string; requestedBy: string }): Promise<void> {
    try {
      const input = await this.readInput(job.speciesId, job.sourceId);
      const answer = await this.provider().complete({
        system: SYSTEM_PROMPT,
        user: buildUserPrompt(input),
        maxOutputTokens: 8_000,
      });
      const { kept, discarded } = parseProposals(answer.text, input.authorizedAbstract);
      await this.writeProposals(job, kept);
      await this.db.query(
        `UPDATE ai_extractions SET status = 'completed', model_version = $2, response_id = $3,
                proposed_count = $4, discarded_count = $5, finished_at = now() WHERE id = $1`,
        [job.id, answer.model, answer.responseId, kept.length, discarded],
      );
      this.logger.log(`extraction ${job.id}: ${kept.length} proposition(s), ${discarded} écartée(s)`);
    } catch (error) {
      const message = error instanceof AiProviderError ? error.message : "L'extraction a échoué";
      await this.db.query(
        "UPDATE ai_extractions SET status = 'failed', safe_message = $2, finished_at = now() WHERE id = $1",
        [job.id, message],
      );
      this.logger.warn(`extraction ${job.id}: ${message}`);
    }
  }

  /**
   * Écrit les propositions retenues comme affirmations `pending`, reliées à leur source et à l'extraction qui les
   * a produites. `created_by` est le réviseur qui a lancé l'extraction : c'est lui qui en répond, et la table de
   * liaison dit que la rédaction vient d'un modèle.
   */
  private async writeProposals(
    job: { id: string; speciesId: string; sourceId: string; requestedBy: string },
    proposals: ProposedAssertion[],
  ): Promise<void> {
    if (!proposals.length) return;
    await this.db.transaction(async (manager) => {
      for (const proposal of proposals) {
        const rows = await manager.query<Array<{ id: string }>>(
          `INSERT INTO documentary_assertions(species_id, category, evidence_nature, statement, plant_part,
             preparation, administration_route, reported_dose, reported_duration, population, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [
            job.speciesId, proposal.category, proposal.evidenceNature, proposal.statement, proposal.plantPart,
            proposal.preparation, proposal.administrationRoute, proposal.reportedDose, proposal.reportedDuration,
            proposal.population, job.requestedBy,
          ],
        );
        await manager.query(
          'INSERT INTO assertion_sources(assertion_id, source_id, relevant_passage) VALUES ($1, $2, $3)',
          [rows[0].id, job.sourceId, proposal.quotedPassage],
        );
        await manager.query(
          'INSERT INTO ai_extraction_assertions(assertion_id, extraction_id, quoted_passage) VALUES ($1, $2, $3)',
          [rows[0].id, job.id, proposal.quotedPassage],
        );
      }
    });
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
    if (!key) throw new AiProviderError("La couche d'aide documentaire n'est pas configurée");
    return environment.aiProvider === 'anthropic'
      ? new AnthropicProvider(key, environment.aiModel, environment.aiTimeoutMs)
      : new OpenRouterProvider(key, environment.aiModel, environment.aiTimeoutMs);
  }
}

function readAuthors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (typeof entry === 'string' ? entry : String((entry as { name?: unknown })?.name ?? '')))
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 12);
}
