import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { returnedRow } from '../database/returning.js';
import { SECTION_TITLES, SYNTHESIS_SECTIONS, type SynthesisSection } from './ai-synthesis.prompt.js';

/** Une synthèse telle qu'un rapport la fige (point 14 de l'ADR-0034). */
export interface AcceptedSynthesis {
  id: string;
  provider: string;
  model: string;
  modelVersion: string;
  generatedAt: string;
  reviewedAt: string;
  sections: Array<{ section: SynthesisSection; title: string; text: string }>;
  coverage: { covered: Array<{ category: string; count: number }>; missing: string[] };
  assertionCount: number;
}

/**
 * J10, second livrable (ADR-0034, points 2, 10 et 14) : la décision du réviseur sur une synthèse.
 *
 * Séparé de la production : ce fichier est le seul à pouvoir écrire `review_status`, et il n'appelle aucun
 * fournisseur. Le code qui parle au modèle n'a donc aucun chemin pour faire entrer sa propre sortie dans un
 * rapport — c'est la règle du cahier des charges, « la validation humaine est obligatoire », rendue structurelle.
 */
@Injectable()
export class AiSynthesisReviewService {
  constructor(private readonly db: DataSource) {}

  /** Ce que l'écran de revue affiche : les exécutions récentes et la synthèse en vigueur. */
  async overview(speciesId: string) {
    const [runs, current] = await Promise.all([
      this.db.query<Array<Record<string, unknown>>>(
        `SELECT id, status, review_status AS "reviewStatus", provider, model, model_version AS "modelVersion",
                sections, coverage, assertion_count AS "assertionCount", metabolite_count AS "metaboliteCount",
                discarded_count AS "discardedCount", safe_message AS "safeMessage", review_note AS "reviewNote",
                created_at AS "createdAt", finished_at AS "finishedAt", reviewed_at AS "reviewedAt"
           FROM ai_syntheses WHERE species_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [speciesId],
      ),
      this.current(speciesId),
    ]);
    return { runs, current };
  }

  /**
   * La dernière synthèse acceptée de l'espèce, ou `null`. C'est la seule lecture que le rapport fait : sans
   * validation, la rubrique garde son « non réalisée » (point 10).
   */
  async current(speciesId: string): Promise<AcceptedSynthesis | null> {
    const rows = await this.db.query<Array<{
      id: string; provider: string; model: string; modelVersion: string; sections: unknown; coverage: unknown;
      assertionCount: number; createdAt: Date | string; reviewedAt: Date | string;
    }>>(
      `SELECT id, provider, model, model_version AS "modelVersion", sections, coverage,
              assertion_count AS "assertionCount", created_at AS "createdAt", reviewed_at AS "reviewedAt"
         FROM ai_syntheses
        WHERE species_id = $1 AND review_status = 'accepted' AND status = 'completed'
        ORDER BY reviewed_at DESC LIMIT 1`,
      [speciesId],
    );
    if (!rows.length) return null;
    const row = rows[0];
    return {
      id: row.id,
      provider: row.provider,
      model: row.model,
      modelVersion: row.modelVersion,
      generatedAt: asIsoDate(row.createdAt),
      reviewedAt: asIsoDate(row.reviewedAt),
      sections: readSections(row.sections),
      coverage: readCoverage(row.coverage),
      assertionCount: Number(row.assertionCount),
    };
  }

  /**
   * Accepte ou rejette une synthèse. Une synthèse déjà tranchée ne se retranche pas : refaire la synthèse est une
   * nouvelle exécution, et un rapport déjà archivé n'en est pas affecté (point 14).
   */
  async review(id: string, decision: 'accepted' | 'rejected', note: string, user: AuthenticatedUser) {
    const updated = returnedRow<{ id: string; speciesId: string }>(
      await this.db.query(
        `UPDATE ai_syntheses SET review_status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4
          WHERE id = $1 AND review_status = 'pending' AND status = 'completed'
          RETURNING id, species_id AS "speciesId"`,
        [id, decision, user.id, note.slice(0, 2_000)],
      ),
    );
    if (!updated) {
      // Distinguer les deux cas : « cette synthèse n'existe pas » et « elle a déjà été tranchée, ou n'a pas abouti ».
      const exists = await this.db.query<Array<{ id: string }>>('SELECT id FROM ai_syntheses WHERE id = $1', [id]);
      if (!exists.length) throw new NotFoundException();
      throw new BadRequestException('synthesis_not_reviewable');
    }
    await this.db.query(
      "INSERT INTO audit_events(actor_id, entity_type, entity_id, action) VALUES ($1, 'ai_synthesis', $2, $3)",
      [user.id, id, decision === 'accepted' ? 'synthesis_accepted' : 'synthesis_rejected'],
    );
    return { id: updated.id, reviewStatus: decision };
  }
}

/** Les sections telles qu'elles ont été produites, remises dans l'ordre du rapport et titrées à la lecture. */
function readSections(value: unknown): AcceptedSynthesis['sections'] {
  if (!Array.isArray(value)) return [];
  const sections: AcceptedSynthesis['sections'] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const section = String(row['section'] ?? '') as SynthesisSection;
    const text = typeof row['text'] === 'string' ? row['text'] : '';
    if (!SYNTHESIS_SECTIONS.includes(section) || !text) continue;
    sections.push({ section, title: SECTION_TITLES[section], text });
  }
  return sections.sort((a, b) => SYNTHESIS_SECTIONS.indexOf(a.section) - SYNTHESIS_SECTIONS.indexOf(b.section));
}

function readCoverage(value: unknown): AcceptedSynthesis['coverage'] {
  const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const covered = Array.isArray(row['covered']) ? row['covered'] : [];
  const missing = Array.isArray(row['missing']) ? row['missing'] : [];
  return {
    covered: covered
      .filter((entry): entry is { category: string; count: number } => !!entry && typeof entry === 'object')
      .map((entry) => ({ category: String(entry.category ?? ''), count: Number(entry.count ?? 0) }))
      .filter((entry) => entry.category),
    missing: missing.map((entry) => String(entry)).filter(Boolean),
  };
}

function asIsoDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}
