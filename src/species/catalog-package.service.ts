import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { CreateCatalogPackageDto } from './catalog-package.dto.js';
import { LOTUS_ATTRIBUTION, readPhytochemistry } from '../insilico/phytochemistry-read.js';
import { returnedRow } from '../database/returning.js';

const PHYTOCHEMISTRY_PAGE_SIZE = 20;

@Injectable()
export class CatalogPackageService {
  constructor(private readonly db: DataSource) {}
  list(user: AuthenticatedUser) {
    return this.db.query(`SELECT id,slug,name,description,scope_type AS "scopeType",filters,version,status,item_count AS "itemCount",estimated_bytes AS "estimatedBytes",published_at AS "publishedAt" FROM catalog_packages WHERE ($1='admin' OR status='published') ORDER BY name`, [user.role]);
  }
  async create(input: CreateCatalogPackageDto, user: AuthenticatedUser) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)) throw new BadRequestException('Invalid package slug');
    const rows = await this.db.query<Array<{ id: string }>>(`INSERT INTO catalog_packages(slug,name,description,scope_type,filters,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [input.slug, input.name.trim(), input.description?.trim() ?? '', input.scopeType, JSON.stringify(input.filters), user.id]);
    return { id: rows[0].id, status: 'draft' };
  }
  async publish(id: string) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query<Array<{ filters: Record<string, string> }>>('SELECT filters FROM catalog_packages WHERE id=$1 FOR UPDATE', [id]);
      if (!rows[0]) throw new NotFoundException();
      const filters = rows[0].filters ?? {};
      const values: string[] = [];
      const where = [`s.validation_status='validated'`];
      const add = (value: string) => { values.push(value.toLowerCase()); return `$${values.length + 1}`; };
      if (filters['family']) where.push(`lower(s.family)=${add(filters['family'])}`);
      if (filters['genus']) where.push(`lower(s.genus)=${add(filters['genus'])}`);
      if (filters['region']) where.push(`EXISTS(SELECT 1 FROM species_distributions d WHERE d.species_id=s.id AND lower(d.region) LIKE ${add(`%${filters['region']}%`)})`);
      await manager.query('DELETE FROM catalog_package_species WHERE package_id=$1', [id]);
      await manager.query(`INSERT INTO catalog_package_species(package_id,species_id) SELECT $1,s.id FROM botanical_species s WHERE ${where.join(' AND ')}`, [id, ...values]);
      const row = returnedRow<{ id: string; status: string; version: number; item_count: number; estimated_bytes: string }>(
        await manager.query(`UPDATE catalog_packages SET status='published',version=version+1,published_at=now(),item_count=(SELECT count(*) FROM catalog_package_species WHERE package_id=$1),estimated_bytes=(SELECT count(*)*16000 FROM catalog_package_species WHERE package_id=$1) WHERE id=$1 RETURNING id,status,version,item_count,estimated_bytes`, [id]));
      if (!row) throw new NotFoundException();
      return { id: row.id, status: row.status, version: Number(row.version), itemCount: Number(row.item_count), estimatedBytes: Number(row.estimated_bytes) };
    });
  }
  async species(id: string, page = 1, pageSize = 50) {
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const safeSize = Math.min(100, Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 50);
    const packages = await this.db.query<Array<{ status: string }>>('SELECT status FROM catalog_packages WHERE id=$1', [id]);
    if (!packages[0] || packages[0].status !== 'published') throw new NotFoundException();
    const count = await this.db.query<Array<{ total: number }>>('SELECT count(*)::int total FROM catalog_package_species WHERE package_id=$1', [id]);
    const items = await this.db.query(`SELECT s.id,s.scientific_name AS "scientificName",s.genus,s.family,s.taxonomic_author AS "taxonomicAuthor",s.validation_status AS "validationStatus",s.version FROM catalog_package_species p JOIN botanical_species s ON s.id=p.species_id WHERE p.package_id=$1 ORDER BY s.scientific_name LIMIT $2 OFFSET $3`, [id, safeSize, (safePage - 1) * safeSize]);
    return { items, page: safePage, pageSize: safeSize, total: count[0]?.total ?? 0, pages: Math.ceil((count[0]?.total ?? 0) / safeSize) };
  }
  async phytochemistry(id: string, page = 1) {
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;
    const packages = await this.db.query<Array<{ status: string }>>('SELECT status FROM catalog_packages WHERE id=$1', [id]);
    if (!packages[0] || packages[0].status !== 'published') throw new NotFoundException();
    const join = `FROM catalog_package_species p WHERE p.package_id=$1 AND EXISTS(SELECT 1 FROM species_metabolite_evidence e WHERE e.species_id=p.species_id AND e.review_status='accepted')`;
    const count = await this.db.query<Array<{ total: number }>>(`SELECT count(*)::int total ${join}`, [id]);
    const rows = await this.db.query<Array<{ id: string }>>(`SELECT p.species_id AS id ${join} ORDER BY p.species_id LIMIT $2 OFFSET $3`, [id, PHYTOCHEMISTRY_PAGE_SIZE, (safePage - 1) * PHYTOCHEMISTRY_PAGE_SIZE]);
    const molecules = await readPhytochemistry(this.db, rows.map((row) => row.id), ['accepted']);
    const total = count[0]?.total ?? 0;
    return { attribution: LOTUS_ATTRIBUTION, items: rows.map((row) => ({ speciesId: row.id, metabolites: molecules.get(row.id) ?? [] })),
      page: safePage, pageSize: PHYTOCHEMISTRY_PAGE_SIZE, total, pages: Math.ceil(total / PHYTOCHEMISTRY_PAGE_SIZE) };
  }
}
