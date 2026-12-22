import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { SubmissionStatus, ToxicityTool } from './toxicity.dto.js';
import { returnedRow, returnedRows } from '../database/returning.js';

export interface SubmissionMolecule { id: string; inchikey: string; name: string; smiles: string }
/** Molécule d'un lot et l'état de SON fichier (amendement de l'ADR-0027 : un fichier par molécule). */
export interface SubmissionMoleculeFile extends SubmissionMolecule {
  sourceFileName: string; sourceSha256: string | null; sourceBytes: number | null;
  depositedAt: string | null; importedAt: string | null; analysisStatus: string | null; analysisError: string | null;
  predictionCount: number;
}
export interface SubmissionRow {
  id: string; speciesId: string; tool: ToxicityTool; toolVersion: string; predictedOn: string | null; status: SubmissionStatus;
  moleculeCount: number; sourceFileName: string; sourceSha256: string | null; sourceBytes: number | null; resultSummary: Record<string, unknown>;
  note: string; requestedBy: string; requestedByName: string; createdAt: string; importedAt: string | null;
  analysisStatus: string | null; analysisError: string | null;
}
export interface PredictionRow {
  id: string; submissionId: string; metaboliteId: string; metaboliteName: string; inchikey: string; category: string;
  endpointKey: string; endpointLabel: string; outcome: string | null; numericValue: number | null; unit: string | null;
  classLabel: string | null; probability: number | null; modelName: string; modelVersion: string;
  reviewStatus: 'pending' | 'accepted' | 'rejected'; reviewNote: string; toolVersion: string; predictedOn: string | null;
}

/** Lectures et écritures de la toxicologie prédictive (J8, ADR-0027). Le calcul reste au serveur de calcul. */
@Injectable()
export class ToxicityRepository {
  constructor(private readonly db: DataSource) {}

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> { return this.db.transaction(work); }

  /** Molécules acceptées de l'espèce : seules celles qu'un réviseur a validées peuvent être soumises (J7). */
  acceptedMolecules(speciesId: string, manager: DataSource | EntityManager = this.db): Promise<SubmissionMolecule[]> {
    return manager.query(`SELECT DISTINCT m.id, m.inchikey, coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS name,
        m.canonical_smiles AS smiles
      FROM species_metabolite_evidence e JOIN metabolites m ON m.id = e.metabolite_id
      WHERE e.species_id = $1 AND e.review_status = 'accepted' ORDER BY name`, [speciesId]);
  }

  async createSubmission(manager: EntityManager, input: { speciesId: string; tool: string; toolVersion: string; predictedOn: string | null;
    note: string; requestedBy: string; requestSha256: string }, molecules: SubmissionMolecule[]): Promise<string> {
    const rows = await manager.query(`INSERT INTO toxicity_submissions (species_id, tool, tool_version, predicted_on, note, requested_by,
        request_sha256, molecule_count) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [input.speciesId, input.tool, input.toolVersion, input.predictedOn, input.note, input.requestedBy, input.requestSha256, molecules.length]) as Array<{ id: string }>;
    const id = rows[0].id;
    for (const molecule of molecules) {
      await manager.query('INSERT INTO toxicity_submission_molecules (submission_id, metabolite_id, submitted_smiles) VALUES ($1, $2, $3)',
        [id, molecule.id, molecule.smiles]);
    }
    await this.audit(manager, input.requestedBy, 'toxicity_submission', id, 'created');
    return id;
  }

  async submission(id: string): Promise<SubmissionRow | null> {
    const rows = await this.db.query(`${SUBMISSION_SELECT} WHERE s.id = $1`, [id]) as SubmissionRow[];
    return rows[0] ?? null;
  }

  submissions(speciesId: string, limit = 20): Promise<SubmissionRow[]> {
    return this.db.query(`${SUBMISSION_SELECT} WHERE s.species_id = $1 ORDER BY s.created_at DESC LIMIT $2`, [speciesId, limit]);
  }

  molecules(submissionId: string): Promise<SubmissionMolecule[]> {
    return this.db.query(`SELECT m.id, m.inchikey, coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS name,
        t.submitted_smiles AS smiles
      FROM toxicity_submission_molecules t JOIN metabolites m ON m.id = t.metabolite_id
      WHERE t.submission_id = $1 ORDER BY name`, [submissionId]);
  }

  /** Molécules du lot avec l'état de leur propre fichier : c'est ce que l'écran liste, une ligne par molécule. */
  moleculeFiles(submissionId: string): Promise<SubmissionMoleculeFile[]> {
    return this.db.query(`SELECT m.id, m.inchikey, coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS name,
        t.submitted_smiles AS smiles, t.source_file_name AS "sourceFileName", t.source_sha256 AS "sourceSha256",
        t.source_bytes AS "sourceBytes", t.deposited_at AS "depositedAt", t.imported_at AS "importedAt",
        a.status AS "analysisStatus", a.safe_message AS "analysisError",
        (SELECT count(*)::int FROM toxicity_predictions p WHERE p.submission_id = t.submission_id AND p.metabolite_id = t.metabolite_id) AS "predictionCount"
      FROM toxicity_submission_molecules t JOIN metabolites m ON m.id = t.metabolite_id
      LEFT JOIN insilico_analyses a ON a.id = t.analysis_id
      WHERE t.submission_id = $1 ORDER BY name`, [submissionId]);
  }

  /**
   * Enregistre le fichier d'UNE molécule du lot et crée son job d'import. Les prédictions effacées sont celles de
   * cette seule molécule : déposer de nouveau pour l'une n'efface pas le travail fait sur les autres.
   */
  attachMoleculeResults(submissionId: string, metaboliteId: string, file: { name: string; sha256: string; bytes: number; objectKey: string },
    speciesId: string, userId: string): Promise<string> {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(`INSERT INTO insilico_analyses (kind, species_id, requested_by, parameters, progress)
        VALUES ('toxicity_import', $1, $2, $3::jsonb, '{"step":"queued"}'::jsonb) RETURNING id`,
        [speciesId, userId, JSON.stringify({ submissionId, metaboliteId, fileName: file.name })]) as Array<{ id: string }>;
      await manager.query(`UPDATE toxicity_submission_molecules SET source_file_name = $3, source_sha256 = $4, source_bytes = $5,
        object_key = $6, analysis_id = $7, deposited_at = now(), imported_at = NULL
        WHERE submission_id = $1 AND metabolite_id = $2`,
        [submissionId, metaboliteId, file.name, file.sha256, file.bytes, file.objectKey, rows[0].id]);
      await manager.query('DELETE FROM toxicity_predictions WHERE submission_id = $1 AND metabolite_id = $2', [submissionId, metaboliteId]);
      // Le lot repasse « en import » : il redeviendra « à valider » quand le serveur de calcul aura lu ce fichier.
      await manager.query(`UPDATE toxicity_submissions SET status = 'importing' WHERE id = $1
        AND status IN ('awaiting_results', 'awaiting_validation', 'failed', 'importing')`, [submissionId]);
      await this.audit(manager, userId, 'toxicity_submission', submissionId, 'molecule_results_uploaded');
      return rows[0].id;
    });
  }

  /** La molécule appartient-elle au lot ? Le dépôt par molécule n'accepte rien d'autre. */
  async submissionMolecule(submissionId: string, metaboliteId: string): Promise<SubmissionMolecule | null> {
    const rows = await this.db.query(`SELECT m.id, m.inchikey, coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS name,
        t.submitted_smiles AS smiles
      FROM toxicity_submission_molecules t JOIN metabolites m ON m.id = t.metabolite_id
      WHERE t.submission_id = $1 AND t.metabolite_id = $2`, [submissionId, metaboliteId]) as SubmissionMolecule[];
    return rows[0] ?? null;
  }

  /** Enregistre le fichier déposé et crée le job d'import. Les deux dans la même transaction. */
  attachResults(id: string, file: { name: string; sha256: string; bytes: number; objectKey: string }, speciesId: string, userId: string): Promise<string> {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(`INSERT INTO insilico_analyses (kind, species_id, requested_by, parameters, progress)
        VALUES ('toxicity_import', $1, $2, $3::jsonb, '{"step":"queued"}'::jsonb) RETURNING id`,
        [speciesId, userId, JSON.stringify({ submissionId: id, fileName: file.name })]) as Array<{ id: string }>;
      await manager.query(`UPDATE toxicity_submissions SET source_file_name = $2, source_sha256 = $3, source_bytes = $4, object_key = $5,
        analysis_id = $6, status = 'importing', result_summary = '{}'::jsonb WHERE id = $1`,
        [id, file.name, file.sha256, file.bytes, file.objectKey, rows[0].id]);
      await manager.query('DELETE FROM toxicity_predictions WHERE submission_id = $1', [id]);
      await this.audit(manager, userId, 'toxicity_submission', id, 'results_uploaded');
      return rows[0].id;
    });
  }

  predictions(submissionIds: string[], statuses: Array<'pending' | 'accepted' | 'rejected'>): Promise<PredictionRow[]> {
    if (!submissionIds.length) return Promise.resolve([]);
    return this.db.query(`SELECT p.id, p.submission_id AS "submissionId", p.metabolite_id AS "metaboliteId",
        coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS "metaboliteName", m.inchikey, p.category,
        p.endpoint_key AS "endpointKey", p.endpoint_label AS "endpointLabel", p.outcome, p.numeric_value AS "numericValue", p.unit,
        p.class_label AS "classLabel", p.probability, p.model_name AS "modelName", p.model_version AS "modelVersion",
        p.review_status AS "reviewStatus", p.review_note AS "reviewNote", s.tool_version AS "toolVersion", s.predicted_on AS "predictedOn"
      FROM toxicity_predictions p JOIN metabolites m ON m.id = p.metabolite_id JOIN toxicity_submissions s ON s.id = p.submission_id
      WHERE p.submission_id = ANY($1::uuid[]) AND p.review_status = ANY($2::varchar[])
      ORDER BY "metaboliteName", p.category, p.endpoint_label`, [submissionIds, statuses]);
  }

  /** Prédictions acceptées d'une espèce, pour la fiche et les rapports (J8.1). */
  acceptedForSpecies(speciesId: string): Promise<PredictionRow[]> {
    return this.db.query(`SELECT p.id, p.submission_id AS "submissionId", p.metabolite_id AS "metaboliteId",
        coalesce(nullif(m.preferred_name, ''), m.iupac_name, m.inchikey) AS "metaboliteName", m.inchikey, p.category,
        p.endpoint_key AS "endpointKey", p.endpoint_label AS "endpointLabel", p.outcome, p.numeric_value AS "numericValue", p.unit,
        p.class_label AS "classLabel", p.probability, p.model_name AS "modelName", p.model_version AS "modelVersion",
        p.review_status AS "reviewStatus", p.review_note AS "reviewNote", s.tool_version AS "toolVersion", s.predicted_on AS "predictedOn"
      FROM toxicity_predictions p JOIN metabolites m ON m.id = p.metabolite_id JOIN toxicity_submissions s ON s.id = p.submission_id
      WHERE s.species_id = $1 AND p.review_status = 'accepted' ORDER BY "metaboliteName", p.category, p.endpoint_label`, [speciesId]);
  }

  async counts(speciesId: string): Promise<Record<'pending' | 'accepted' | 'rejected', number>> {
    const rows = await this.db.query(`SELECT p.review_status AS status, count(*)::int AS total FROM toxicity_predictions p
      JOIN toxicity_submissions s ON s.id = p.submission_id WHERE s.species_id = $1 GROUP BY 1`, [speciesId]) as Array<{ status: 'pending' | 'accepted' | 'rejected'; total: number }>;
    const counts = { pending: 0, accepted: 0, rejected: 0 };
    for (const row of rows) counts[row.status] = row.total;
    return counts;
  }

  /** Décision de revue. Un lot dont toutes les prédictions sont examinées passe à « terminé ». */
  async review(ids: string[], decision: 'accepted' | 'rejected', note: string, actorId: string): Promise<{ updated: number; completedSubmissions: number }> {
    return this.db.transaction(async (manager) => {
      const updated = await manager.query(`UPDATE toxicity_predictions SET review_status = $2, reviewed_by = $3, reviewed_at = now(),
        review_note = $4 WHERE id = ANY($1::uuid[]) RETURNING id, submission_id`, [ids, decision, actorId, note]);
      const changed = returnedRows<{ id: string; submission_id: string }>(updated);
      const submissionIds = [...new Set(changed.map((row) => row.submission_id))];
      let completed: Array<{ id: string }> = [];
      if (submissionIds.length) {
        const result = await manager.query(`UPDATE toxicity_submissions s SET status = 'completed'
          WHERE s.id = ANY($1::uuid[]) AND s.status = 'awaiting_validation'
            AND NOT EXISTS (SELECT 1 FROM toxicity_predictions p WHERE p.submission_id = s.id AND p.review_status = 'pending') RETURNING s.id`, [submissionIds]);
        completed = returnedRows<{ id: string }>(result);
      }
      for (const row of changed) await this.audit(manager, actorId, 'toxicity_prediction', row.id, decision);
      return { updated: changed.length, completedSubmissions: completed.length };
    });
  }

  async cancel(id: string, actorId: string): Promise<boolean> {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(`UPDATE toxicity_submissions SET status = 'cancelled' WHERE id = $1
        AND status IN ('awaiting_results', 'importing', 'failed') RETURNING id`, [id]);
      const row = returnedRow<{ id: string }>(rows);
      if (!row) return false;
      await manager.query(`UPDATE insilico_analyses SET cancel_requested = true,
        status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END
        WHERE id = (SELECT analysis_id FROM toxicity_submissions WHERE id = $1) AND status IN ('pending', 'running')`, [id]);
      await this.audit(manager, actorId, 'toxicity_submission', id, 'cancelled');
      return true;
    });
  }

  private audit(manager: EntityManager, actorId: string, entityType: string, entityId: string, action: string): Promise<unknown> {
    return manager.query('INSERT INTO audit_events (actor_id, entity_type, entity_id, action, revision) VALUES ($1, $2, $3, $4, 1)',
      [actorId, entityType, entityId, action]);
  }
}

const SUBMISSION_SELECT = `SELECT s.id, s.species_id AS "speciesId", s.tool, s.tool_version AS "toolVersion", s.predicted_on AS "predictedOn",
  s.status, s.molecule_count AS "moleculeCount", s.source_file_name AS "sourceFileName", s.source_sha256 AS "sourceSha256",
  s.source_bytes AS "sourceBytes", s.result_summary AS "resultSummary", s.note, s.requested_by AS "requestedBy",
  coalesce(u.display_name, '') AS "requestedByName", s.created_at AS "createdAt", s.imported_at AS "importedAt",
  a.status AS "analysisStatus", a.safe_message AS "analysisError"
  FROM toxicity_submissions s LEFT JOIN users u ON u.id = s.requested_by LEFT JOIN insilico_analyses a ON a.id = s.analysis_id`;
