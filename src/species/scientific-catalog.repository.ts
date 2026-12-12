import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { createHash } from 'node:crypto';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ListScientificImportItemsDto } from './scientific-import.dto.js';
import { returnedRow } from '../database/returning.js';
@Injectable()
export class ScientificCatalogRepository {
  constructor(private readonly db: DataSource) {}
  fingerprint(names: string[], source = 'federated', idempotencyKey = '') {
    return createHash('sha256')
      .update(
        JSON.stringify(
          { names: [...new Set(names.map((n) => n.trim().toLowerCase()))].sort(), source, idempotencyKey },
        ),
      )
      .digest('hex');
  }
  async createImport(names: string[], userId: string, options: { source: string; mergeStrategy: string; idempotencyKey?: string }) {
    const fingerprint = this.fingerprint(names, options.source, options.idempotencyKey);
    const prior = await this.db.query<Array<{ id: string }>>(
      'SELECT id FROM scientific_imports WHERE fingerprint=$1',
      [fingerprint],
    );
    if (prior[0]) return { importId: prior[0].id, reused: true };
    const rows = await this.db.query<Array<{ id: string }>>(
      `INSERT INTO scientific_imports(fingerprint,requested_by,status,providers,requested_names,source,merge_strategy,total_count,configuration) VALUES($1,$2,'queued',$3,$4,$5,$6,$7,$8) RETURNING id`,
      [
        fingerprint,
        userId,
        JSON.stringify(options.source === 'gbif' ? ['gbif'] : ['gbif', 'inaturalist', 'wikimedia_commons', 'europe_pmc', 'pubmed']),
        JSON.stringify(names),
        options.source,
        options.mergeStrategy,
        names.length,
        JSON.stringify({ idempotencyKey: options.idempotencyKey ?? null }),
      ],
    );
    return { importId: rows[0].id, reused: false };
  }
  async getImport(importId: string) {
    const rows = await this.db.query<Array<{ id: string; status: string; requested_names: string[]; checkpoint: { nextIndex?: number }; processed_count: number; error_count: number; source: string }>>(
      'SELECT id,status,requested_names,checkpoint,processed_count,error_count,source FROM scientific_imports WHERE id=$1', [importId],
    );
    return rows[0] ?? null;
  }
  async markRunning(importId: string) {
    await this.db.query(`UPDATE scientific_imports SET status='running',started_at=COALESCE(started_at,now()),paused_at=NULL,last_error=NULL WHERE id=$1 AND status IN ('queued','running')`, [importId]);
  }
  async checkpoint(importId: string, nextIndex: number, processed: number, errors: number) {
    await this.db.query(`UPDATE scientific_imports SET checkpoint=jsonb_build_object('nextIndex',$2::int),processed_count=$3,error_count=$4 WHERE id=$1`, [importId, nextIndex, processed, errors]);
  }
  async recordError(importId: string, source: string, code: string, message: string, retryable: boolean) {
    await this.db.query(`INSERT INTO scientific_import_errors(import_id,source,error_code,safe_message,retryable) VALUES($1,$2,$3,$4,$5)`, [importId, source, code.slice(0, 80), message.slice(0, 500), retryable]);
  }
  async pause(importId: string) {
    return returnedRow<{ id: string; status: string }>(await this.db.query(`UPDATE scientific_imports SET status='paused',paused_at=now() WHERE id=$1 AND status IN ('queued','running') RETURNING id,status`, [importId]));
  }
  async queue(importId: string) {
    return returnedRow<{ id: string; status: string }>(await this.db.query(`UPDATE scientific_imports SET status='queued',paused_at=NULL WHERE id=$1 AND status IN ('paused','failed','partial') RETURNING id,status`, [importId]));
  }
  async recoverableImports() {
    return this.db.query<Array<{ id: string }>>(`SELECT id FROM scientific_imports WHERE status IN ('queued','running') ORDER BY created_at`);
  }
  async addItem(
    importId: string,
    name: string,
    payload: Record<string, unknown>,
    status: 'pending' | 'ambiguous' | 'error',
    errorCode: string | null = null,
  ) {
    await this.db.query(
      `INSERT INTO scientific_import_items(import_id,requested_name,normalized_name,status,candidate_payload,error_code,source,record_fingerprint,attempt_count,last_attempt_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,now()) ON CONFLICT(import_id,requested_name) DO UPDATE SET attempt_count=scientific_import_items.attempt_count+1,last_attempt_at=now()`,
      [
        importId,
        name,
        String(
          (payload['gbif'] as Record<string, unknown> | undefined)?.[
            'canonicalName'
          ] ?? '',
        ) || null,
        status,
        JSON.stringify(payload),
        errorCode,
        String((payload['gbif'] as Record<string, unknown> | undefined)?.['source'] ?? 'federated'),
        createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
      ],
    );
  }
  async existingItemStatus(importId: string, name: string) {
    const rows = await this.db.query<Array<{ status: string }>>(
      'SELECT status FROM scientific_import_items WHERE import_id=$1 AND requested_name=$2',
      [importId, name],
    );
    return rows[0]?.status ?? null;
  }
  async finish(importId: string, processed: number, errors: number) {
    await this.db.query(
      `UPDATE scientific_imports SET status=$2,processed_count=$3,error_count=$4,completed_at=now() WHERE id=$1`,
      [importId, errors ? (processed ? 'partial' : 'failed') : 'review_pending', processed, errors],
    );
  }
  listImports() {
    return this.db.query(
      `SELECT i.*,count(x.id)::int item_count,count(x.id) FILTER(WHERE x.status='pending')::int pending_count FROM scientific_imports i LEFT JOIN scientific_import_items x ON x.import_id=i.id GROUP BY i.id ORDER BY i.created_at DESC LIMIT 100`,
    );
  }
  async items(options: ListScientificImportItemsDto) {
    const importId = options.importId ?? null;
    const status = options.status ?? 'all';
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    const offset = (page - 1) * pageSize;
    const statusClause = `($2::text='all' OR ($2::text='reviewable' AND x.status IN ('pending','ambiguous')) OR x.status=$2::text)`;
    const [rows, summaries] = await Promise.all([
      this.db.query<Array<Record<string, unknown>>>(
        `SELECT x.*,i.created_at AS import_created_at
         FROM scientific_import_items x
         JOIN scientific_imports i ON i.id=x.import_id
         WHERE ($1::uuid IS NULL OR x.import_id=$1) AND ${statusClause}
         ORDER BY x.created_at,x.id LIMIT $3 OFFSET $4`,
        [importId, status, pageSize, offset],
      ),
      this.db.query<Array<{ total: number; filtered_total: number; pending: number; ambiguous: number; accepted: number; rejected: number; error: number }>>(
        `SELECT count(*)::int AS total,
          count(*) FILTER(WHERE ${statusClause})::int AS filtered_total,
          count(*) FILTER(WHERE status='pending')::int AS pending,
          count(*) FILTER(WHERE status='ambiguous')::int AS ambiguous,
          count(*) FILTER(WHERE status='accepted')::int AS accepted,
          count(*) FILTER(WHERE status='rejected')::int AS rejected,
          count(*) FILTER(WHERE status='error')::int AS error
         FROM scientific_import_items x WHERE ($1::uuid IS NULL OR import_id=$1)`,
        [importId, status],
      ),
    ]);
    const filteredTotal = Number(summaries[0]?.filtered_total ?? 0);
    return {
      items: rows,
      page,
      pageSize,
      total: filteredTotal,
      pages: filteredTotal ? Math.ceil(filteredTotal / pageSize) : 0,
      counts: summaries[0] ?? { total: 0, pending: 0, ambiguous: 0, accepted: 0, rejected: 0, error: 0 },
    };
  }

  async batchAccept(
    importId: string,
    note: string,
    user: AuthenticatedUser,
  ) {
    return this.db.transaction(async (m) => {
      const imports = await m.query<Array<{ id: string }>>(
        'SELECT id FROM scientific_imports WHERE id=$1 FOR UPDATE',
        [importId],
      );
      if (!imports[0]) throw new Error('not_found');
      const items = await m.query<Array<{ id: string; candidate_payload: Record<string, unknown> }>>(
        `SELECT id,candidate_payload FROM scientific_import_items
         WHERE import_id=$1 AND status='pending'
         ORDER BY created_at,id FOR UPDATE LIMIT 500`,
        [importId],
      );
      for (const item of items) {
        const speciesId = await this.acceptCandidate(m, item.candidate_payload, user.id);
        await m.query(
          `UPDATE scientific_import_items SET status='accepted',reviewed_by=$2,review_note=$3,reviewed_at=now(),species_id=$4 WHERE id=$1`,
          [item.id, user.id, note, speciesId],
        );
        await m.query(
          `INSERT INTO audit_events(actor_id,entity_type,entity_id,action,revision) VALUES($1,'scientific_import',$2,'batch_accepted',1)`,
          [user.id, item.id],
        );
      }
      const remaining = await m.query<Array<{ count: number }>>(
        `SELECT count(*)::int AS count FROM scientific_import_items WHERE import_id=$1 AND status='pending'`,
        [importId],
      );
      return { accepted: items.length, remaining: Number(remaining[0]?.count ?? 0) };
    });
  }
  async review(
    itemId: string,
    decision: 'accepted' | 'rejected',
    note: string,
    user: AuthenticatedUser,
  ) {
    return this.db.transaction(async (m) => {
      const rows = await m.query<
        Array<{
          id: string;
          status: string;
          candidate_payload: Record<string, unknown>;
        }>
      >(
        'SELECT id,status,candidate_payload FROM scientific_import_items WHERE id=$1 FOR UPDATE',
        [itemId],
      );
      const item = rows[0];
      if (!item) throw new Error('not_found');
      if (item.status !== 'pending' && item.status !== 'ambiguous')
        throw new Error('already_reviewed');
      if (decision === 'rejected') {
        await m.query(
          `UPDATE scientific_import_items SET status='rejected',reviewed_by=$2,review_note=$3,reviewed_at=now() WHERE id=$1`,
          [itemId, user.id, note],
        );
        return { id: itemId, status: 'rejected' };
      }
      const speciesId = await this.acceptCandidate(
        m,
        item.candidate_payload,
        user.id,
      );
      await m.query(
        `UPDATE scientific_import_items SET status='accepted',reviewed_by=$2,review_note=$3,reviewed_at=now(),species_id=$4 WHERE id=$1`,
        [itemId, user.id, note, speciesId],
      );
      await m.query(
        `INSERT INTO audit_events(actor_id,entity_type,entity_id,action,revision) VALUES($1,'scientific_import',$2,'accepted',1)`,
        [user.id, itemId],
      );
      return { id: itemId, status: 'accepted', speciesId };
    });
  }
  private async acceptCandidate(
    m: EntityManager,
    payload: Record<string, unknown>,
    actorId: string,
  ) {
    const gbif = payload['gbif'] as Record<string, unknown>;
    const canonical = String(gbif['canonicalName'] ?? '').trim();
    if (!canonical || payload['ambiguous']) throw new Error('ambiguous');
    const existing = await m.query<Array<{ id: string }>>(
      `SELECT id FROM botanical_species WHERE lower(scientific_name)=lower($1) AND validation_status<>'retired' LIMIT 1`,
      [canonical],
    );
    let id = existing[0]?.id;
    if (!id) {
      const full = String(gbif['scientificName'] ?? canonical);
      const author = full.slice(canonical.length).trim();
      const parts = canonical.split(/\s+/);
      const created = await m.query<Array<{ id: string }>>(
        `INSERT INTO botanical_species(scientific_name,genus,family,taxonomic_author,specific_epithet,taxon_rank,taxonomic_status,external_identifiers,validation_status,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'draft',$9) RETURNING id`,
        [
          canonical,
          String(gbif['genus'] ?? parts[0]),
          String(gbif['family'] ?? ''),
          author,
          parts[1] ?? '',
          String(gbif['rank'] ?? 'species').toLowerCase(),
          String(gbif['status'] ?? 'unchecked').toLowerCase(),
          JSON.stringify({
            gbif: String(gbif['usageKey']),
            gbifUrl: String(gbif['sourceUrl'] ?? ''),
          }),
          actorId,
        ],
      );
      id = created[0].id;
      await m.query(
        'INSERT INTO botanical_descriptions(species_id,geographic_distribution) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [
          id,
          Number(gbif['cameroonOccurrenceCount'] ?? 0) > 0
            ? 'Occurrences publiques signalées au Cameroun par GBIF; interprétation géographique à vérifier.'
            : '',
        ],
      );
      await m.query(
        `INSERT INTO taxonomic_history(species_id,provider,event_type,external_id,current_value,source_url,created_by) VALUES($1,'gbif','imported',$2,$3,$4,$5)`,
        [id, String(gbif['usageKey'] ?? '') || null, JSON.stringify({ scientificName: canonical, status: gbif['status'], rank: gbif['rank'] }), String(gbif['sourceUrl'] ?? '') || null, actorId],
      );
    }
    if (gbif['usageKey'])
      await m.query(
        `INSERT INTO taxon_external_identifiers(species_id,provider,external_id,canonical_url,verified_at) VALUES($1,'gbif',$2,$3,now()) ON CONFLICT(provider,external_id) DO UPDATE SET species_id=EXCLUDED.species_id,canonical_url=EXCLUDED.canonical_url,verified_at=now()`,
        [id, String(gbif['usageKey']), String(gbif['sourceUrl'] ?? '') || null],
      );
    const inaturalist = ((payload['enrichments'] as Record<string, unknown> | undefined)?.['inaturalist']) as Record<string, unknown> | undefined;
    if (inaturalist?.['matched'] && inaturalist['externalId'])
      await m.query(
        `INSERT INTO taxon_external_identifiers(species_id,provider,external_id,canonical_url,verified_at) VALUES($1,'inaturalist',$2,$3,now()) ON CONFLICT(provider,external_id) DO NOTHING`,
        [id, String(inaturalist['externalId']), String(inaturalist['sourceUrl'] ?? '') || null],
      );
    for (const synonym of (
      (payload['synonyms'] as Record<string, unknown>[]) ?? []
    ).slice(0, 100)) {
      const name = String(synonym['scientificName'] ?? '').trim();
      if (name)
        await m.query(
          `INSERT INTO species_synonyms(species_id,scientific_name,authorship,external_source,external_id) VALUES($1,$2,$3,'gbif',$4) ON CONFLICT DO NOTHING`,
          [
            id,
            name,
            String(synonym['authorship'] ?? ''),
            String(synonym['key'] ?? '') || null,
          ],
        );
    }
    for (const image of (payload['images'] as Record<string, unknown>[]) ??
      []) {
      await m.query(
        `INSERT INTO reference_images(species_id,view_type,source_provider,source_url,image_url,thumbnail_url,creator,license,license_url,attribution,external_id,availability,mime_type,byte_size,source_sha1,retrieved_at) VALUES($1,$2,'wikimedia_commons',$3,$4,$5,$6,$7,$8,$9,$10,'external_link',$11,$12,$13,$14) ON CONFLICT(source_provider,source_url) DO UPDATE SET thumbnail_url=EXCLUDED.thumbnail_url,retrieved_at=EXCLUDED.retrieved_at`,
        [
          id,
          String(image['viewType'] ?? 'unknown'),
          image['sourceUrl'],
          image['imageUrl'],
          image['thumbnailUrl'] || null,
          image['creator'], image['license'], image['licenseUrl'] || null,
          image['attribution'], image['externalId'], image['mimeType'] || null,
          image['byteSize'] || null, image['sourceSha1'] || null,
          image['retrievedAt'] || new Date().toISOString(),
        ],
      );
    }
    for (const source of (payload['literature'] as Record<string, unknown>[]) ??
      []) {
      const inserted = await m.query<Array<{ id: string }>>(
        // J10 (ADR-0034) : le résumé n'est écrit que lorsque la licence l'autorise, et une saisie manuelle déjà
        // faite n'est jamais écrasée par un import qui n'apporte rien.
        `INSERT INTO scientific_sources(provider,external_id,authors,publication_year,title,container_title,doi,pmid,official_url,publication_type,rights,license,authorized_abstract) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(provider,external_id) DO UPDATE SET accessed_at=now(), authorized_abstract=CASE WHEN EXCLUDED.authorized_abstract <> '' THEN EXCLUDED.authorized_abstract ELSE scientific_sources.authorized_abstract END RETURNING id`,
        [
          source['provider'],
          source['externalId'],
          JSON.stringify(
            String(source['authors'] ?? '')
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          ),
          source['year'],
          source['title'],
          source['containerTitle'],
          source['doi'] || null,
          source['pmid'] || null,
          source['officialUrl'],
          boundedText(source['publicationType'], 120),
          source['rights'],
          source['license'],
          boundedText(source['authorizedAbstract'], 12_000),
        ],
      );
      await m.query(
        `INSERT INTO species_sources(species_id,source_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
        [id, inserted[0].id],
      );
    }
    return id;
  }
}

function boundedText(value: unknown, maxLength: number) {
  return String(value ?? '').slice(0, maxLength);
}
