import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { createHash } from 'node:crypto';
import type { AuthenticatedUser } from '../auth/auth.types.js';
@Injectable()
export class ScientificCatalogRepository {
  constructor(private readonly db: DataSource) {}
  fingerprint(names: string[]) {
    return createHash('sha256')
      .update(
        JSON.stringify(
          [...new Set(names.map((n) => n.trim().toLowerCase()))].sort(),
        ),
      )
      .digest('hex');
  }
  async createImport(names: string[], userId: string) {
    const fingerprint = this.fingerprint(names);
    const prior = await this.db.query<Array<{ id: string }>>(
      'SELECT id FROM scientific_imports WHERE fingerprint=$1',
      [fingerprint],
    );
    if (prior[0]) return { importId: prior[0].id, reused: true };
    const rows = await this.db.query<Array<{ id: string }>>(
      `INSERT INTO scientific_imports(fingerprint,requested_by,status,providers,requested_names) VALUES($1,$2,'running',$3,$4) RETURNING id`,
      [
        fingerprint,
        userId,
        JSON.stringify(['gbif', 'wikimedia_commons', 'europe_pmc']),
        JSON.stringify(names),
      ],
    );
    return { importId: rows[0].id, reused: false };
  }
  async addItem(
    importId: string,
    name: string,
    payload: Record<string, unknown>,
    status: 'pending' | 'ambiguous' | 'error',
    errorCode: string | null = null,
  ) {
    await this.db.query(
      `INSERT INTO scientific_import_items(import_id,requested_name,normalized_name,status,candidate_payload,error_code) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(import_id,requested_name) DO NOTHING`,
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
      ],
    );
  }
  async finish(importId: string, processed: number, errors: number) {
    await this.db.query(
      `UPDATE scientific_imports SET status=$2,processed_count=$3,error_count=$4,completed_at=now() WHERE id=$1`,
      [importId, errors ? 'partial' : 'review_pending', processed, errors],
    );
  }
  listImports() {
    return this.db.query(
      `SELECT i.*,count(x.id)::int item_count,count(x.id) FILTER(WHERE x.status='pending')::int pending_count FROM scientific_imports i LEFT JOIN scientific_import_items x ON x.import_id=i.id GROUP BY i.id ORDER BY i.created_at DESC LIMIT 100`,
    );
  }
  items(importId?: string) {
    return this.db.query(
      `SELECT x.*,i.created_at AS import_created_at FROM scientific_import_items x JOIN scientific_imports i ON i.id=x.import_id WHERE ($1::uuid IS NULL OR x.import_id=$1) ORDER BY x.created_at`,
      [importId ?? null],
    );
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
    }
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
        `INSERT INTO reference_images(species_id,view_type,source_provider,source_url,image_url,creator,license,license_url,attribution,external_id,availability) VALUES($1,$2,'wikimedia_commons',$3,$4,$5,$6,$7,$8,$9,'external_link') ON CONFLICT(source_provider,source_url) DO NOTHING`,
        [
          id,
          String(image['viewType'] ?? 'unknown'),
          image['sourceUrl'],
          image['imageUrl'],
          image['creator'],
          image['license'],
          image['licenseUrl'] || null,
          image['attribution'],
          image['externalId'],
        ],
      );
    }
    for (const source of (payload['literature'] as Record<string, unknown>[]) ??
      []) {
      const inserted = await m.query<Array<{ id: string }>>(
        `INSERT INTO scientific_sources(provider,external_id,authors,publication_year,title,container_title,doi,pmid,official_url,publication_type,rights,license) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(provider,external_id) DO UPDATE SET accessed_at=now() RETURNING id`,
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
          source['publicationType'],
          source['rights'],
          source['license'],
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
