import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ListScientificEnrichmentResultsDto } from './scientific-enrichment.dto.js';
import { returnedRow } from '../database/returning.js';

@Injectable()
export class ScientificEnrichmentRepository {
  constructor(private readonly db: DataSource) {}

  async dashboard() {
    const rows = await this.db.query<Array<Record<string, unknown>>>(`
      SELECT
        (SELECT count(*)::int FROM botanical_species) AS total,
        (SELECT count(DISTINCT species_id)::int FROM scientific_enrichment_results WHERE status='accepted') AS enriched,
        (SELECT count(*)::int FROM scientific_enrichment_results WHERE status IN ('review_pending','conflict')) AS review_pending,
        (SELECT count(*)::int FROM scientific_enrichment_results WHERE status='error') AS errors,
        (SELECT max(reviewed_at) FROM scientific_enrichment_results WHERE status='accepted') AS last_enrichment
    `);
    const row = rows[0] ?? {};
    const total = Number(row['total'] ?? 0), enriched = Number(row['enriched'] ?? 0);
    return { total, enriched, awaitingEnrichment: Math.max(0, total - enriched), reviewPending: Number(row['review_pending'] ?? 0), errors: Number(row['errors'] ?? 0), lastEnrichment: row['last_enrichment'] ?? null };
  }

  async speciesPreview(speciesIds: string[]) {
    return this.db.query<Array<Record<string, unknown>>>(
      `SELECT s.id,s.scientific_name,s.family,s.genus,s.version,s.last_verified_at,
       (SELECT count(*)::int FROM reference_images i WHERE i.species_id=s.id) AS image_count,
       (SELECT count(*)::int FROM scientific_sources r JOIN species_sources sr ON sr.source_id=r.id WHERE sr.species_id=s.id) AS source_count,
       EXISTS(SELECT 1 FROM scientific_enrichment_results e WHERE e.species_id=s.id AND e.status='accepted') AS previously_enriched
       FROM botanical_species s WHERE s.id=ANY($1::uuid[]) ORDER BY s.scientific_name`,
      [speciesIds],
    );
  }

  async createJob(speciesIds: string[], providers: string[], idempotencyKey: string, userId: string) {
    const uniqueIds = [...new Set(speciesIds)].sort();
    const existing = await this.speciesPreview(uniqueIds);
    if (existing.length !== uniqueIds.length) throw new Error('species_not_found');
    const fingerprint = createHash('sha256').update(JSON.stringify({ speciesIds: uniqueIds, providers: [...providers].sort(), idempotencyKey })).digest('hex');
    const prior = await this.db.query<Array<{ id: string; status: string }>>('SELECT id,status FROM scientific_enrichment_jobs WHERE fingerprint=$1', [fingerprint]);
    if (prior[0]) return { ...prior[0], reused: true };
    const rows = await this.db.query<Array<{ id: string; status: string }>>(
      `INSERT INTO scientific_enrichment_jobs(fingerprint,requested_by,species_ids,providers,total_count,configuration)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status`,
      [fingerprint, userId, uniqueIds, JSON.stringify(providers), uniqueIds.length, JSON.stringify({ idempotencyKey })],
    );
    return { ...rows[0], reused: false };
  }

  listJobs() {
    return this.db.query(`SELECT j.*,
      count(r.id)::int AS result_count,
      count(r.id) FILTER(WHERE r.status IN ('review_pending','conflict'))::int AS review_count
      FROM scientific_enrichment_jobs j LEFT JOIN scientific_enrichment_results r ON r.job_id=j.id
      GROUP BY j.id ORDER BY j.created_at DESC LIMIT 100`);
  }

  async results(query: ListScientificEnrichmentResultsDto) {
    const jobId = query.jobId ?? null, status = query.status ?? 'all', page = query.page ?? 1, pageSize = query.pageSize ?? 20;
    const offset = (page - 1) * pageSize;
    const [items, totals] = await Promise.all([
      this.db.query(
        `SELECT r.*,s.scientific_name,s.family FROM scientific_enrichment_results r
         JOIN botanical_species s ON s.id=r.species_id
         WHERE ($1::uuid IS NULL OR r.job_id=$1) AND ($2::text='all' OR r.status=$2)
         ORDER BY r.created_at,r.id LIMIT $3 OFFSET $4`,
        [jobId, status, pageSize, offset],
      ),
      this.db.query<Array<{ total: number }>>(
        `SELECT count(*)::int total FROM scientific_enrichment_results r WHERE ($1::uuid IS NULL OR r.job_id=$1) AND ($2::text='all' OR r.status=$2)`,
        [jobId, status],
      ),
    ]);
    const total = Number(totals[0]?.total ?? 0);
    return { items, page, pageSize, total, pages: total ? Math.ceil(total / pageSize) : 0 };
  }

  getJob(id: string) {
    return this.db.query<Array<{ id: string; status: string; species_ids: string[]; providers: string[]; checkpoint: { nextIndex?: number }; processed_count: number; error_count: number }>>(
      'SELECT id,status,species_ids,providers,checkpoint,processed_count,error_count FROM scientific_enrichment_jobs WHERE id=$1', [id],
    ).then((rows) => rows[0] ?? null);
  }
  recoverableJobs() { return this.db.query<Array<{ id: string }>>(`SELECT id FROM scientific_enrichment_jobs WHERE status IN ('queued','running') ORDER BY created_at`); }
  species(id: string) { return this.db.query<Array<Record<string, unknown>>>('SELECT * FROM botanical_species WHERE id=$1', [id]).then((rows) => rows[0] ?? null); }
  markRunning(id: string) { return this.db.query(`UPDATE scientific_enrichment_jobs SET status='running',started_at=COALESCE(started_at,now()),paused_at=NULL,last_error=NULL WHERE id=$1 AND status IN ('queued','running')`, [id]); }
  checkpoint(id: string, nextIndex: number, processed: number, errors: number) { return this.db.query(`UPDATE scientific_enrichment_jobs SET checkpoint=jsonb_build_object('nextIndex',$2::int),processed_count=$3,error_count=$4 WHERE id=$1`, [id, nextIndex, processed, errors]); }
  finish(id: string, processed: number, errors: number) { return this.db.query(`UPDATE scientific_enrichment_jobs SET status=$2,processed_count=$3,error_count=$4,completed_at=now() WHERE id=$1`, [id, errors ? (processed ? 'partial' : 'failed') : 'review_pending', processed, errors]); }
  pause(id: string) { return this.db.query(`UPDATE scientific_enrichment_jobs SET status='paused',paused_at=now() WHERE id=$1 AND status IN ('queued','running') RETURNING id,status`, [id]).then((result) => returnedRow<{ id: string; status: string }>(result)); }
  queue(id: string) { return this.db.query(`UPDATE scientific_enrichment_jobs SET status='queued',paused_at=NULL WHERE id=$1 AND status IN ('paused','failed','partial') RETURNING id,status`, [id]).then((result) => returnedRow<{ id: string; status: string }>(result)); }
  cancel(id: string) { return this.db.query(`UPDATE scientific_enrichment_jobs SET status='cancelled',completed_at=now() WHERE id=$1 AND status IN ('queued','running','paused') RETURNING id,status`, [id]).then((result) => returnedRow<{ id: string; status: string }>(result)); }

  async saveResult(jobId: string, speciesId: string, result: { status: string; current: Record<string, unknown>; proposed: Record<string, unknown>; sources: unknown[]; unavailable: string[]; errorCode?: string; safeMessage?: string }) {
    await this.db.query(
      `INSERT INTO scientific_enrichment_results(job_id,species_id,status,current_snapshot,proposed_changes,source_summary,unavailable_fields,error_code,safe_message)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT(job_id,species_id) DO UPDATE SET status=EXCLUDED.status,current_snapshot=EXCLUDED.current_snapshot,proposed_changes=EXCLUDED.proposed_changes,source_summary=EXCLUDED.source_summary,unavailable_fields=EXCLUDED.unavailable_fields,error_code=EXCLUDED.error_code,safe_message=EXCLUDED.safe_message,updated_at=now()`,
      [jobId, speciesId, result.status, JSON.stringify(result.current), JSON.stringify(result.proposed), JSON.stringify(result.sources), JSON.stringify(result.unavailable), result.errorCode ?? null, result.safeMessage ?? null],
    );
  }

  async failedSpecies(jobId: string) {
    const rows = await this.db.query<Array<{ species_id: string }>>(`SELECT species_id FROM scientific_enrichment_results WHERE job_id=$1 AND status='error'`, [jobId]);
    return rows.map((row) => row.species_id);
  }

  async review(resultId: string, decision: 'accepted' | 'rejected', note: string, user: AuthenticatedUser) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query<Array<Record<string, unknown>>>(`SELECT * FROM scientific_enrichment_results WHERE id=$1 FOR UPDATE`, [resultId]);
      const result = rows[0];
      if (!result) throw new Error('not_found');
      if (!['review_pending', 'conflict', 'no_change'].includes(String(result['status']))) throw new Error('already_reviewed');
      if (decision === 'rejected') {
        await manager.query(`UPDATE scientific_enrichment_results SET status='rejected',reviewed_by=$2,review_note=$3,reviewed_at=now(),updated_at=now() WHERE id=$1`, [resultId, user.id, note]);
        await this.audit(manager, user.id, resultId, 'enrichment_rejected');
        await this.completeJobWhenReviewed(manager, String(result['job_id']));
        return { id: resultId, status: 'rejected' };
      }
      const proposed = result['proposed_changes'] as Record<string, unknown>;
      const snapshot = result['current_snapshot'] as Record<string, unknown>;
      const speciesId = String(result['species_id']);
      const current = (await manager.query<Array<{ version: number }>>('SELECT version FROM botanical_species WHERE id=$1 FOR UPDATE', [speciesId]))[0];
      if (!current) throw new Error('species_not_found');
      if (Number(snapshot['version']) !== current.version) throw new Error('stale_proposal');
      await this.applyAccepted(manager, speciesId, proposed, user.id);
      await manager.query(`UPDATE scientific_enrichment_results SET status='accepted',reviewed_by=$2,review_note=$3,reviewed_at=now(),updated_at=now() WHERE id=$1`, [resultId, user.id, note]);
      await this.audit(manager, user.id, resultId, 'enrichment_accepted');
      await this.completeJobWhenReviewed(manager, String(result['job_id']));
      return { id: resultId, status: 'accepted', speciesId };
    });
  }

  private async applyAccepted(manager: EntityManager, speciesId: string, proposed: Record<string, unknown>, actorId: string) {
    const taxonomy = proposed['taxonomy'] as Record<string, unknown> | undefined;
    if (taxonomy && !taxonomy['ambiguous']) {
      await manager.query(
        `UPDATE botanical_species SET scientific_name=$2,genus=$3,family=$4,taxonomic_author=$5,taxon_rank=$6,taxonomic_status=$7,last_verified_at=now(),version=version+1,updated_at=now() WHERE id=$1`,
        [speciesId, bounded(taxonomy['scientificName'], 240), bounded(taxonomy['genus'], 120), bounded(taxonomy['family'], 160), bounded(taxonomy['taxonomicAuthor'], 200), bounded(taxonomy['rank'], 40) || 'species', bounded(taxonomy['status'], 40) || 'unchecked'],
      );
      await manager.query(
        `INSERT INTO taxonomic_history(species_id,provider,event_type,external_id,current_value,source_url,created_by) VALUES($1,'gbif','enrichment_accepted',$2,$3,$4,$5)`,
        [speciesId, bounded(taxonomy['externalId'], 300) || null, JSON.stringify(taxonomy), bounded(taxonomy['sourceUrl'], 2000) || null, actorId],
      );
    }
    for (const identifier of arrayRecords(proposed['externalIdentifiers'])) {
      if (!identifier['provider'] || !identifier['externalId']) continue;
      await manager.query(
        `INSERT INTO taxon_external_identifiers(species_id,provider,external_id,canonical_url,verified_at) VALUES($1,$2,$3,$4,now())
         ON CONFLICT(species_id,provider) DO UPDATE SET external_id=EXCLUDED.external_id,canonical_url=EXCLUDED.canonical_url,verified_at=now()`,
        [speciesId, bounded(identifier['provider'], 40), bounded(identifier['externalId'], 300), bounded(identifier['canonicalUrl'], 2000) || null],
      );
    }
    for (const synonym of arrayRecords(proposed['synonyms']).slice(0, 100)) {
      const name = bounded(synonym['scientificName'], 240);
      if (!name) continue;
      await manager.query(
        `INSERT INTO species_synonyms(species_id,scientific_name,authorship,external_source,external_id) VALUES($1,$2,$3,'gbif',$4) ON CONFLICT DO NOTHING`,
        [speciesId, name, bounded(synonym['authorship'], 200), bounded(synonym['key'], 160) || null],
      );
    }
    for (const source of arrayRecords(proposed['literature'])) {
      const provider = bounded(source['provider'], 40), externalId = bounded(source['externalId'], 300), title = bounded(source['title'], 1000), officialUrl = bounded(source['officialUrl'], 2000);
      if (!provider || !externalId || !title || !officialUrl) continue;
      const inserted = await manager.query<Array<{ id: string }>>(
        `INSERT INTO scientific_sources(provider,external_id,authors,publication_year,title,container_title,doi,pmid,official_url,publication_type,rights,license)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT(provider,external_id) DO UPDATE SET accessed_at=now() RETURNING id`,
        [provider, externalId, JSON.stringify(String(source['authors'] ?? '').split(',').map((value) => value.trim()).filter(Boolean)), source['year'] ?? null, title, bounded(source['containerTitle'], 500), bounded(source['doi'], 300) || null, bounded(source['pmid'], 40) || null, officialUrl, bounded(source['publicationType'], 120), bounded(source['rights'], 500), bounded(source['license'], 200)],
      );
      await manager.query(`INSERT INTO species_sources(species_id,source_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, [speciesId, inserted[0].id]);
    }
  }

  private audit(manager: EntityManager, actorId: string, entityId: string, action: string) {
    return manager.query(`INSERT INTO audit_events(actor_id,entity_type,entity_id,action,revision) VALUES($1,'scientific_enrichment',$2,$3,1)`, [actorId, entityId, action]);
  }

  private completeJobWhenReviewed(manager: EntityManager, jobId: string) {
    return manager.query(
      `UPDATE scientific_enrichment_jobs j SET status='completed',completed_at=COALESCE(completed_at,now())
       WHERE j.id=$1 AND NOT EXISTS(SELECT 1 FROM scientific_enrichment_results r WHERE r.job_id=j.id AND r.status IN ('review_pending','conflict','no_change'))`,
      [jobId],
    );
  }
}

function bounded(value: unknown, max: number) { return String(value ?? '').trim().slice(0, max); }
function arrayRecords(value: unknown): Record<string, unknown>[] { return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : []; }
