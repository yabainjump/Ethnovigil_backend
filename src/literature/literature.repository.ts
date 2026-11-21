import { Injectable, PayloadTooLargeException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FieldEvent, LiteratureAssertion } from './literature-comparison.js';

export const MAX_COMPARED_EVENTS = 50_000;

export interface SpeciesRow { id: string; scientificName: string; validationStatus: string }

/**
 * Lectures de la comparaison terrain/littérature (ADR-0025). Une observation est rattachée à une espèce par son
 * identification validée (J4) ou, à défaut, par son nom scientifique présumé (nom accepté ou synonyme du catalogue).
 */
@Injectable()
export class LiteratureRepository {
  constructor(private readonly dataSource: DataSource) {}

  async fieldEvents(): Promise<FieldEvent[]> {
    const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM adverse_events a JOIN observations o ON o.id = a.observation_id
      JOIN surveys s ON s.id = o.survey_id WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL`) as Array<{ count: number }>;
    if (count > MAX_COMPARED_EVENTS) throw new PayloadTooLargeException('Too many manifestations to compare in memory');
    const rows = await this.dataSource.query(`
      SELECT a.observation_id AS "observationId", o.confirmed_species_id AS confirmed, p.species_id AS presumed,
        coalesce(nullif(btrim(o.presumed_scientific_name), ''), o.local_name) AS "plantLabel",
        a.normalized_term_id AS "normalizedTermId", a.normalized_term AS "normalizedTerm", a.normalization_status AS "normalizationStatus",
        CASE WHEN cardinality(a.body_systems) > 0 THEN a.body_systems ELSE ARRAY[a.body_system] END AS "bodySystems", a.severity, a.evolution
      FROM adverse_events a
      JOIN observations o ON o.id = a.observation_id JOIN surveys s ON s.id = o.survey_id
      LEFT JOIN LATERAL (
        SELECT b.id AS species_id FROM botanical_species b WHERE btrim(o.presumed_scientific_name) <> '' AND lower(b.scientific_name) = lower(btrim(o.presumed_scientific_name))
        UNION ALL
        SELECT y.species_id FROM species_synonyms y WHERE btrim(o.presumed_scientific_name) <> '' AND lower(y.scientific_name) = lower(btrim(o.presumed_scientific_name))
        LIMIT 1) p ON true
      WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL`) as Array<Record<string, unknown>>;
    return rows.map((row) => {
      const confirmed = (row['confirmed'] as string | null) ?? null; const presumed = (row['presumed'] as string | null) ?? null;
      return {
        observationId: String(row['observationId']), speciesId: confirmed ?? presumed, link: confirmed ? 'confirmed' : presumed ? 'presumed' : 'none',
        plantLabel: String(row['plantLabel'] ?? '').trim() || 'Nom non renseigné', normalizedTermId: (row['normalizedTermId'] as string | null) ?? null,
        normalizedTerm: String(row['normalizedTerm'] ?? ''), normalizationStatus: String(row['normalizationStatus'] ?? 'pending'),
        bodySystems: (row['bodySystems'] as string[] | null) ?? [], severity: String(row['severity'] ?? 'unknown'), evolution: String(row['evolution'] ?? 'unknown'),
      } satisfies FieldEvent;
    });
  }

  /** Observations rattachées à une espèce, y compris sans manifestation, pour les effectifs de la comparaison. */
  async linkedObservationCounts(): Promise<Array<{ speciesId: string; confirmed: number; presumed: number }>> {
    return this.dataSource.query(`
      WITH linked AS (
        SELECT o.id, o.confirmed_species_id AS confirmed,
          (SELECT b.id FROM botanical_species b WHERE btrim(o.presumed_scientific_name) <> '' AND lower(b.scientific_name) = lower(btrim(o.presumed_scientific_name))
           UNION ALL SELECT y.species_id FROM species_synonyms y WHERE btrim(o.presumed_scientific_name) <> '' AND lower(y.scientific_name) = lower(btrim(o.presumed_scientific_name)) LIMIT 1) AS presumed
        FROM observations o JOIN surveys s ON s.id = o.survey_id WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL)
      SELECT coalesce(confirmed, presumed) AS "speciesId", count(*) FILTER (WHERE confirmed IS NOT NULL)::int AS confirmed,
        count(*) FILTER (WHERE confirmed IS NULL)::int AS presumed
      FROM linked WHERE coalesce(confirmed, presumed) IS NOT NULL GROUP BY 1`);
  }

  /** Affirmations validées comparables, avec leurs seules références acceptées. */
  async assertions(speciesIds: string[]): Promise<LiteratureAssertion[]> {
    if (!speciesIds.length) return [];
    const rows = await this.dataSource.query(`
      SELECT a.id, a.species_id AS "speciesId", a.category, a.evidence_nature AS "evidenceNature", a.statement, a.population,
        a.normalized_term_id AS "normalizedTermId", coalesce(t.label, '') AS "normalizedTerm", coalesce(t.body_system, 'unclassified') AS "bodySystem",
        coalesce(jsonb_agg(jsonb_build_object('title', r.title, 'authors', r.authors, 'year', r.publication_year, 'journal', r.container_title, 'doi', r.doi,
          'url', r.official_url, 'passage', x.relevant_passage, 'page', x.relevant_page)) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS sources
      FROM documentary_assertions a
      LEFT JOIN normalized_terms t ON t.id = a.normalized_term_id
      LEFT JOIN assertion_sources x ON x.assertion_id = a.id
      LEFT JOIN scientific_sources r ON r.id = x.source_id AND r.review_status = 'accepted'
      WHERE a.species_id = ANY($1::uuid[]) AND a.verification_status = 'accepted'
      GROUP BY a.id, t.label, t.body_system`, [speciesIds]) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row['id']), speciesId: String(row['speciesId']), category: String(row['category']), evidenceNature: String(row['evidenceNature']),
      statement: String(row['statement']), population: String(row['population'] ?? ''), normalizedTermId: (row['normalizedTermId'] as string | null) ?? null,
      normalizedTerm: String(row['normalizedTerm'] ?? ''), bodySystem: String(row['bodySystem'] ?? 'unclassified'),
      sources: ((row['sources'] as Array<Record<string, unknown>>) ?? []).map((source) => ({
        title: String(source['title'] ?? ''), authors: authorsText(source['authors']), year: typeof source['year'] === 'number' ? source['year'] : null,
        journal: String(source['journal'] ?? ''), doi: (source['doi'] as string | null) ?? null, url: String(source['url'] ?? ''),
        passage: String(source['passage'] ?? ''), page: String(source['page'] ?? '') })),
    }));
  }

  species(ids: string[]): Promise<SpeciesRow[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.dataSource.query(`SELECT id, scientific_name AS "scientificName", validation_status AS "validationStatus" FROM botanical_species WHERE id = ANY($1::uuid[])`, [ids]);
  }

  async termSystems(): Promise<Map<string, string>> {
    const rows = await this.dataSource.query('SELECT id, body_system AS "bodySystem" FROM normalized_terms') as Array<{ id: string; bodySystem: string }>;
    return new Map(rows.map((row) => [row.id, row.bodySystem]));
  }

  async speciesWithAssertions(): Promise<string[]> {
    const rows = await this.dataSource.query(`SELECT DISTINCT species_id AS id FROM documentary_assertions WHERE verification_status = 'accepted' AND category IN ('adverse_effect', 'toxicity')`) as Array<{ id: string }>;
    return rows.map((row) => row.id);
  }
}

function authorsText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  const names = value.map((item) => typeof item === 'string' ? item : typeof item === 'object' && item !== null ? String((item as Record<string, unknown>)['name'] ?? (item as Record<string, unknown>)['family'] ?? '') : '').filter(Boolean);
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} et al.` : names.join(', ');
}
