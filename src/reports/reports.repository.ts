import { Injectable, PayloadTooLargeException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ObservationEntity, SurveyEntity } from '../database/entities.js';
import { readPhytochemistry } from '../insilico/phytochemistry-read.js';
import { ToxicityRepository } from '../insilico/toxicity.repository.js';
import { LiteratureRepository } from '../literature/literature.repository.js';
import { computeFieldStatistics } from '../statistics/field-statistics.js';
import { statObservation } from '../statistics/statistics.service.js';
import type { SnapshotInput } from './report-model.js';

export const MAX_REPORT_OBSERVATIONS = 20_000;

export interface ReportRow {
  id: string; species_id: string; version: number; status: 'draft' | 'validated' | 'rejected'; format: string;
  generated_by: string; generated_by_name: string; generated_at: Date; summary: Record<string, number>;
  data_object_key: string; data_sha256: string; data_bytes: number; pdf_object_key: string; pdf_sha256: string; pdf_bytes: number;
  csv_object_key: string; csv_sha256: string; csv_bytes: number;
  reviewed_by: string | null; reviewed_by_name: string | null; reviewed_at: Date | null; review_note: string;
}
export interface SpeciesHeader { id: string; scientificName: string; validationStatus: string }

/** Lectures des rapports (J8.1, ADR-0030). Le terrain ne compte que les observations à identification confirmée. */
@Injectable()
export class ReportsRepository {
  constructor(private readonly db: DataSource, private readonly literature: LiteratureRepository, private readonly toxicity: ToxicityRepository) {}

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> { return this.db.transaction(work); }

  async species(id: string): Promise<SpeciesHeader | null> {
    const rows = await this.db.query(`SELECT id, scientific_name AS "scientificName", validation_status AS "validationStatus"
      FROM botanical_species WHERE id = $1`, [id]) as SpeciesHeader[];
    return rows[0] ?? null;
  }

  list(speciesId: string): Promise<ReportRow[]> {
    return this.db.query(`${REPORT_SELECT} WHERE r.species_id = $1 ORDER BY r.version DESC`, [speciesId]);
  }

  async get(id: string, manager: DataSource | EntityManager = this.db, lock = false): Promise<ReportRow | null> {
    const rows = await manager.query(`${REPORT_SELECT} WHERE r.id = $1${lock ? ' FOR UPDATE OF r' : ''}`, [id]) as ReportRow[];
    return rows[0] ?? null;
  }

  /** Numéro de la prochaine version, sous verrou de la fiche : deux productions simultanées ne prennent pas le même. */
  async nextVersion(manager: EntityManager, speciesId: string): Promise<number> {
    await manager.query('SELECT id FROM botanical_species WHERE id = $1 FOR UPDATE', [speciesId]);
    const [{ next }] = await manager.query('SELECT coalesce(max(version), 0) + 1 AS next FROM species_reports WHERE species_id = $1', [speciesId]) as Array<{ next: number }>;
    return Number(next);
  }

  async userName(id: string): Promise<string> {
    const rows = await this.db.query('SELECT display_name AS name FROM users WHERE id = $1', [id]) as Array<{ name: string }>;
    return rows[0]?.name ?? 'Utilisateur inconnu';
  }

  /** Tout ce que le rapport contient, lu en une fois. */
  /**
   * Tout l'instantané sauf la synthèse : celle-ci est lue par `AiSynthesisReviewService`, seul responsable de la
   * décision du réviseur (ADR-0034, point 10). Ce dépôt ne nomme donc pas `ai_syntheses`.
   */
  async snapshotInput(speciesId: string, report: SnapshotInput['report']): Promise<Omit<SnapshotInput, 'synthesis'>> {
    const [species] = await this.db.query(`SELECT scientific_name, taxonomic_author, family, genus, taxon_rank, taxonomic_status, validated_at
      FROM botanical_species WHERE id = $1`, [speciesId]) as Array<Record<string, unknown>>;
    const [synonyms, vernacular, identifiers, field, presumed, assertions, metabolites, predictions, analyses, submissions, sources] = await Promise.all([
      this.db.query('SELECT scientific_name AS name FROM species_synonyms WHERE species_id = $1 ORDER BY scientific_name LIMIT 100', [speciesId]) as Promise<Array<{ name: string }>>,
      this.db.query(`SELECT name, language FROM vernacular_names WHERE species_id = $1 AND verification_level IN ('reported', 'verified')
        ORDER BY verification_level DESC, name LIMIT 50`, [speciesId]) as Promise<Array<{ name: string; language: string }>>,
      this.db.query(`SELECT provider, external_id AS "externalId", canonical_url AS url FROM taxon_external_identifiers WHERE species_id = $1 ORDER BY provider`,
        [speciesId]) as Promise<Array<{ provider: string; externalId: string; url: string | null }>>,
      this.fieldStatistics(speciesId),
      this.presumedOnly(speciesId),
      this.literature.assertions([speciesId]),
      readPhytochemistry(this.db, [speciesId], ['accepted']),
      this.toxicity.acceptedForSpecies(speciesId),
      this.db.query(`SELECT kind, status, finished_at AS "finishedAt", tool_versions AS "toolVersions", input_sha256 AS "inputSha256"
        FROM insilico_analyses WHERE species_id = $1 AND status IN ('awaiting_validation', 'completed') ORDER BY finished_at`, [speciesId]),
      this.db.query(`SELECT s.tool, s.tool_version AS version, s.predicted_on::text AS "predictedOn", s.source_sha256 AS "fileSha256"
        FROM toxicity_submissions s WHERE s.species_id = $1
          AND EXISTS (SELECT 1 FROM toxicity_predictions p WHERE p.submission_id = s.id AND p.review_status = 'accepted')
        ORDER BY s.predicted_on NULLS LAST`, [speciesId]),
      this.db.query(`SELECT r.authors, r.publication_year AS year, r.title, r.container_title AS journal, r.doi, r.official_url AS url
        FROM scientific_sources r JOIN species_sources x ON x.source_id = r.id
        WHERE x.species_id = $1 AND r.review_status = 'accepted' ORDER BY r.publication_year DESC NULLS LAST, r.title`, [speciesId]) as Promise<Array<Record<string, unknown>>>,
    ]);
    const molecules = metabolites.get(speciesId) ?? [];
    const lotusVersions = [...new Set(molecules.flatMap((m) => m.evidence.map((e) => e.lotusVersion)).filter((v): v is string => !!v))];
    const lotus = lotusVersions.length ? await this.db.query(`SELECT version, doi, license FROM lotus_releases WHERE version = ANY($1::varchar[]) ORDER BY version`,
      [lotusVersions]) as Array<{ version: string; doi: string; license: string }> : [];
    return {
      report,
      species: {
        id: speciesId, scientificName: String(species['scientific_name']), author: String(species['taxonomic_author'] ?? ''), family: String(species['family'] ?? ''),
        genus: String(species['genus'] ?? ''), rank: String(species['taxon_rank'] ?? ''), taxonomicStatus: String(species['taxonomic_status'] ?? ''),
        validatedAt: species['validated_at'] ? new Date(species['validated_at'] as string).toISOString() : null,
        synonyms: synonyms.map((row) => row.name), vernacularNames: vernacular.map((row) => row.language ? `${row.name} (${row.language})` : row.name), identifiers,
      },
      statistics: field, presumedOnly: presumed, assertions, metabolites: molecules, predictions, lotus,
      analyses: (analyses as Array<Record<string, unknown>>).map((row) => ({ kind: String(row['kind']), status: String(row['status']),
        finishedAt: row['finishedAt'] ? new Date(row['finishedAt'] as string).toISOString() : null,
        toolVersions: (row['toolVersions'] as Record<string, unknown>) ?? {}, inputSha256: (row['inputSha256'] as string | null) ?? null })),
      submissions,
      sources: sources.map((row) => ({ authors: authorsText(row['authors']), year: typeof row['year'] === 'number' ? row['year'] : null, title: String(row['title'] ?? ''),
        journal: String(row['journal'] ?? ''), doi: (row['doi'] as string | null) ?? null, url: (row['url'] as string | null) ?? null })),
    };
  }

  /** Calcul descriptif J6 (ADR-0023) restreint aux observations dont l'identification est confirmée pour l'espèce. */
  private async fieldStatistics(speciesId: string) {
    const count = await this.db.getRepository(ObservationEntity).createQueryBuilder('observation')
      .where('observation.confirmed_species_id = :speciesId', { speciesId }).andWhere('observation.deleted_at IS NULL').getCount();
    if (count > MAX_REPORT_OBSERVATIONS) throw new PayloadTooLargeException('Too many observations for a species report');
    const observations = await this.db.getRepository(ObservationEntity).createQueryBuilder('observation')
      .innerJoin(SurveyEntity, 'survey', 'survey.id = observation.survey_id AND survey.deleted_at IS NULL')
      .leftJoinAndSelect('observation.uses', 'use').leftJoinAndSelect('observation.sources', 'source').leftJoinAndSelect('observation.adverseEvents', 'event')
      .where('observation.confirmed_species_id = :speciesId', { speciesId }).andWhere('observation.deleted_at IS NULL').getMany();
    const surveyIds = [...new Set(observations.map((observation) => observation.surveyId))];
    // La localité n'entre pas dans le rapport : elle n'est pas lue.
    return computeFieldStatistics(surveyIds.map((id) => ({ id, locality: '' })), observations.map(statObservation));
  }

  /** Observations qui ne portent que le nom présumé de l'espèce : signalées, jamais comptées. */
  private async presumedOnly(speciesId: string): Promise<number> {
    const [{ count }] = await this.db.query(`SELECT count(*)::int AS count FROM observations o JOIN surveys s ON s.id = o.survey_id
      WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL AND o.confirmed_species_id IS NULL AND btrim(o.presumed_scientific_name) <> ''
        AND (lower(btrim(o.presumed_scientific_name)) = (SELECT lower(scientific_name) FROM botanical_species WHERE id = $1)
          OR lower(btrim(o.presumed_scientific_name)) IN (SELECT lower(scientific_name) FROM species_synonyms WHERE species_id = $1))`, [speciesId]) as Array<{ count: number }>;
    return count;
  }
}

const REPORT_SELECT = `SELECT r.*, g.display_name AS generated_by_name, v.display_name AS reviewed_by_name
  FROM species_reports r JOIN users g ON g.id = r.generated_by LEFT JOIN users v ON v.id = r.reviewed_by`;

function authorsText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  const names = value.map((author) => typeof author === 'string' ? author : String((author as Record<string, unknown>)?.['name'] ?? (author as Record<string, unknown>)?.['family'] ?? '')).filter(Boolean);
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} et al.` : names.join(', ');
}
