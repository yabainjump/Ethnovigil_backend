import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PrivateFileStorageService } from '../photos/private-photo-storage.service.js';
import { InsilicoRepository } from './insilico.repository.js';
import type { CreateToxicitySubmissionDto, ReviewPredictionsDto } from './toxicity.dto.js';
import { ToxicityRepository, type PredictionRow, type SubmissionMolecule } from './toxicity.repository.js';

export const MAX_RESULTS_BYTES = 4_000_000;
const REVIEWERS = new Set(['reviewer', 'admin']);
/** Rappel affiché partout où une prédiction apparaît (§ 2.4.4 et 2.4.16). */
export const TOXICITY_NOTICE =
  'Prédictions produites par un modèle informatique, sur la seule structure chimique. Elles ne mesurent rien, ne valent pas '
  + 'pour la plante entière et ne décrivent pas un risque pour une personne. Une prédiction négative n’exclut pas un danger.';

/** Fichier que le chercheur soumettra à l'outil : une molécule par ligne, avec sa structure et son identifiant. */
export function moleculesCsv(molecules: SubmissionMolecule[]): string {
  const escape = (value: string) => (/[",;\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return ['smiles,inchikey,name', ...molecules.map((item) => [item.smiles, item.inchikey, item.name].map(escape).join(','))].join('\r\n') + '\r\n';
}

/** Liste exacte des structures soumises : elle identifie le lot et permet de vérifier qu'un fichier lui correspond. */
export function requestFingerprint(molecules: SubmissionMolecule[]): string {
  return createHash('sha256').update(molecules.map((item) => item.inchikey).sort().join('\n')).digest('hex');
}

/**
 * Molécules retenues pour un lot (amendement de l'ADR-0027). Sans sélection, toutes les molécules acceptées, comme
 * avant. Avec une sélection, seulement celles-là — et un identifiant qui n'est pas une molécule acceptée de l'espèce
 * est refusé plutôt qu'ignoré : un lot doit dire exactement ce qui sera soumis.
 */
export function selectMolecules(accepted: SubmissionMolecule[], chosen: string[] | undefined): SubmissionMolecule[] {
  if (!chosen?.length) return accepted;
  const wanted = new Set(chosen);
  const molecules = accepted.filter((molecule) => wanted.has(molecule.id));
  if (molecules.length !== wanted.size) {
    throw new BadRequestException('Every selected molecule must be an accepted molecule of this species');
  }
  return molecules;
}

@Injectable()
export class ToxicityService {
  constructor(private readonly repository: ToxicityRepository, private readonly insilico: InsilicoRepository,
    private readonly storage: PrivateFileStorageService) {}

  async overview(speciesId: string, user: AuthenticatedUser) {
    const species = await this.insilico.species(speciesId);
    if (!species || (user.role === 'collector' && species.validationStatus !== 'validated')) throw new NotFoundException();
    const reviewer = REVIEWERS.has(user.role);
    const [submissions, counts, accepted] = await Promise.all([
      this.repository.submissions(speciesId), this.repository.counts(speciesId), this.repository.acceptedForSpecies(speciesId),
    ]);
    const pending = reviewer
      ? await this.repository.predictions(submissions.filter((row) => row.status === 'awaiting_validation').map((row) => row.id), ['pending'])
      : [];
    return {
      species, notice: TOXICITY_NOTICE, counts, canReview: reviewer,
      canSubmit: species.validationStatus === 'validated',
      submissions: submissions.map((row) => ({ ...row, mine: row.requestedBy === user.id,
        canCancel: (row.requestedBy === user.id || user.role === 'admin') && ['awaiting_results', 'importing', 'failed'].includes(row.status) })),
      accepted: groupByMolecule(accepted), pending: groupByMolecule(pending),
    };
  }

  async create(input: CreateToxicitySubmissionDto, user: AuthenticatedUser) {
    const species = await this.insilico.species(input.speciesId);
    if (!species) throw new NotFoundException();
    if (species.validationStatus !== 'validated') throw new BadRequestException('Species must be validated in the catalogue');
    const accepted = await this.repository.acceptedMolecules(input.speciesId);
    if (!accepted.length) throw new BadRequestException('No accepted molecule to submit: validate the phytochemistry first');
    const molecules = selectMolecules(accepted, input.metaboliteIds);
    try {
      return await this.repository.transaction(async (manager) => {
        const id = await this.repository.createSubmission(manager, {
          speciesId: input.speciesId, tool: input.tool, toolVersion: input.toolVersion.trim(),
          predictedOn: input.predictedOn ?? null, note: (input.note ?? '').trim(), requestedBy: user.id,
          requestSha256: requestFingerprint(molecules),
        }, molecules);
        return { id, status: 'awaiting_results' as const, moleculeCount: molecules.length };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('A submission is already waiting for its results file');
      throw error;
    }
  }

  async moleculesFile(id: string, user: AuthenticatedUser): Promise<{ fileName: string; content: string }> {
    const submission = await this.visible(id, user);
    const molecules = await this.repository.molecules(submission.id);
    return { fileName: `ethnovigil-molecules-${submission.id.slice(0, 8)}.csv`, content: moleculesCsv(molecules) };
  }

  /** État du lot molécule par molécule : laquelle attend encore son fichier, laquelle est lue (ADR-0027 amendé). */
  async moleculeFiles(id: string, user: AuthenticatedUser) {
    const submission = await this.visible(id, user);
    return { submissionId: submission.id, tool: submission.tool, molecules: await this.repository.moleculeFiles(submission.id) };
  }

  /**
   * Dépôt du fichier d'UNE molécule du lot. L'interface web de ProTox n'accepte qu'une molécule à la fois et son
   * export ne la nomme pas : c'est donc ici, et non dans le fichier, que la molécule est désignée.
   */
  async uploadMoleculeResults(id: string, metaboliteId: string, fileName: string, declaredSha256: string | undefined,
    content: Buffer, user: AuthenticatedUser) {
    const submission = await this.visible(id, user);
    if (submission.requestedBy !== user.id && user.role !== 'admin') throw new ForbiddenException('Only the requester or an administrator can upload results');
    if (!['awaiting_results', 'importing', 'awaiting_validation', 'failed'].includes(submission.status)) {
      throw new ConflictException('This submission no longer accepts a results file');
    }
    const molecule = await this.repository.submissionMolecule(submission.id, metaboliteId);
    if (!molecule) throw new NotFoundException();
    const { sha256, objectKey } = await this.storeResults(content, declaredSha256, `${submission.id}/${metaboliteId}`);
    const analysisId = await this.repository.attachMoleculeResults(submission.id, metaboliteId,
      { name: fileName, sha256, bytes: content.length, objectKey }, submission.speciesId, user.id);
    return { id: submission.id, metaboliteId, analysisId, status: 'importing' as const, sha256, bytes: content.length };
  }

  /** Contrôles communs aux deux dépôts, puis écriture dans le stockage privé. */
  private async storeResults(content: Buffer, declaredSha256: string | undefined, folder: string) {
    if (!content?.length) throw new BadRequestException('Empty results file');
    if (content.length > MAX_RESULTS_BYTES) throw new PayloadTooLargeException('Results file too large');
    const sha256 = createHash('sha256').update(content).digest('hex');
    if (declaredSha256 && declaredSha256.toLowerCase() !== sha256) throw new BadRequestException('The uploaded file does not match its declared checksum');
    const objectKey = `insilico/toxicity/${folder}/${sha256.slice(0, 16)}.csv`;
    await this.storage.store(objectKey, content, sha256);
    return { sha256, objectKey };
  }

  async uploadResults(id: string, fileName: string, declaredSha256: string | undefined, content: Buffer, user: AuthenticatedUser) {
    const submission = await this.visible(id, user);
    if (submission.requestedBy !== user.id && user.role !== 'admin') throw new ForbiddenException('Only the requester or an administrator can upload results');
    if (!['awaiting_results', 'importing', 'failed'].includes(submission.status)) throw new ConflictException('This submission no longer accepts a results file');
    const { sha256, objectKey } = await this.storeResults(content, declaredSha256, submission.id);
    const analysisId = await this.repository.attachResults(submission.id, { name: fileName, sha256, bytes: content.length, objectKey },
      submission.speciesId, user.id);
    return { id: submission.id, analysisId, status: 'importing' as const, sha256, bytes: content.length };
  }

  async cancel(id: string, user: AuthenticatedUser) {
    const submission = await this.visible(id, user);
    if (submission.requestedBy !== user.id && user.role !== 'admin') throw new ForbiddenException('Only the requester or an administrator can cancel');
    if (!await this.repository.cancel(id, user.id)) throw new ConflictException('This submission can no longer be cancelled');
    return { id, status: 'cancelled' as const };
  }

  review(input: ReviewPredictionsDto, user: AuthenticatedUser) {
    return this.repository.review([...new Set(input.ids)], input.decision, (input.note ?? '').trim(), user.id);
  }

  private async visible(id: string, user: AuthenticatedUser) {
    const submission = await this.repository.submission(id);
    if (!submission) throw new NotFoundException();
    const species = await this.insilico.species(submission.speciesId);
    if (user.role === 'collector' && species?.validationStatus !== 'validated') throw new NotFoundException();
    return submission;
  }
}

export interface MoleculeToxicity {
  metaboliteId: string; name: string; inchikey: string; predictions: PredictionRow[];
}

/** Regroupe les prédictions par molécule, en conservant leur ordre d'affichage. */
export function groupByMolecule(rows: PredictionRow[]): MoleculeToxicity[] {
  const byMolecule = new Map<string, MoleculeToxicity>();
  for (const row of rows) {
    let molecule = byMolecule.get(row.metaboliteId);
    if (!molecule) {
      molecule = { metaboliteId: row.metaboliteId, name: row.metaboliteName, inchikey: row.inchikey, predictions: [] };
      byMolecule.set(row.metaboliteId, molecule);
    }
    molecule.predictions.push(row);
  }
  return [...byMolecule.values()];
}
