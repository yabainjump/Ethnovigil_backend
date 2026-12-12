import { LOTUS_ATTRIBUTION, readPhytochemistry } from '../insilico/phytochemistry-read.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  AuditEventEntity,
  BotanicalSpeciesEntity,
} from '../database/entities.js';
import type {
  CreateAssertionDto,
  ReviewCatalogItemDto,
  SetAuthorizedAbstractDto,
  SpeciesDto,
  SpeciesValidationDto,
} from './species.dto.js';
import { returnedRow } from '../database/returning.js';
@Injectable()
export class SpeciesService {
  constructor(private readonly db: DataSource) {}
  async createAssertion(
    speciesId: string,
    input: CreateAssertionDto,
    user: AuthenticatedUser,
  ) {
    if (!input.sourceIds.length)
      throw new BadRequestException('At least one precise source is required');
    return this.db.transaction(async (m) => {
      const species = await m
        .getRepository(BotanicalSpeciesEntity)
        .findOneBy({ id: speciesId });
      if (!species) throw new NotFoundException();
      const sources = await m.query<Array<{ id: string }>>(
        "SELECT id FROM scientific_sources WHERE id=ANY($1::uuid[]) AND review_status='accepted'",
        [input.sourceIds],
      );
      if (sources.length !== new Set(input.sourceIds).size)
        throw new BadRequestException(
          'Every source must exist and be accepted',
        );
      if (input.normalizedTermId) {
        const terms = await m.query<Array<{ id: string }>>(
          'SELECT id FROM normalized_terms WHERE id=$1 AND active',
          [input.normalizedTermId],
        );
        if (!terms.length) throw new BadRequestException('unknown_normalized_term');
      }
      const rows = await m.query<Array<{ id: string }>>(
        `INSERT INTO documentary_assertions(species_id,category,evidence_nature,statement,plant_part,preparation,administration_route,reported_dose,reported_duration,population,created_by,normalized_term_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [
          speciesId,
          input.category,
          input.evidenceNature,
          input.statement.trim(),
          input.plantPart ?? '',
          input.preparation ?? '',
          input.administrationRoute ?? '',
          input.reportedDose ?? '',
          input.reportedDuration ?? '',
          input.population ?? '',
          user.id,
          input.normalizedTermId ?? null,
        ],
      );
      for (const sourceId of input.sourceIds)
        await m.query(
          'INSERT INTO assertion_sources(assertion_id,source_id,relevant_passage,relevant_page) VALUES($1,$2,$3,$4)',
          [rows[0].id, sourceId, input.relevantPassage?.trim() ?? '', input.relevantPage?.trim() ?? ''],
        );
      return { id: rows[0].id, status: 'pending' };
    });
  }
  async reviewImage(
    speciesId: string,
    imageId: string,
    input: ReviewCatalogItemDto,
    user: AuthenticatedUser,
  ) {
    const row = returnedRow<{ id: string; status: string }>(await this.db.query(
      `UPDATE reference_images SET validation_status=$3,review_note=$4,reviewed_by=$5,reviewed_at=now() WHERE id=$1 AND species_id=$2 RETURNING id,validation_status AS status`,
      [imageId, speciesId, input.status, input.note ?? '', user.id],
    ));
    if (!row) throw new NotFoundException();
    await this.auditReview(user.id, imageId, `image_${input.status}`);
    return row;
  }
  async reviewAssertion(
    speciesId: string,
    assertionId: string,
    input: ReviewCatalogItemDto,
    user: AuthenticatedUser,
  ) {
    const row = returnedRow<{ id: string; status: string }>(await this.db.query(
      `UPDATE documentary_assertions SET verification_status=$3,review_note=$4,reviewed_by=$5,reviewed_at=now(),updated_at=now() WHERE id=$1 AND species_id=$2 RETURNING id,verification_status AS status`,
      [assertionId, speciesId, input.status, input.note ?? '', user.id],
    ));
    if (!row) throw new NotFoundException();
    await this.auditReview(user.id, assertionId, `assertion_${input.status}`);
    return row;
  }
  /**
   * J10 (ADR-0034) : saisie du résumé autorisé d'une source. Les connecteurs de J4.2 n'importent délibérément que
   * des métadonnées, si bien que ce champ ne peut venir que d'un réviseur, qui recopie ce qu'il a le droit de
   * conserver et déclare sous quels droits. Un résumé vide efface le champ et rend la source non extractible.
   */
  async setAuthorizedAbstract(
    sourceId: string,
    input: SetAuthorizedAbstractDto,
    user: AuthenticatedUser,
  ) {
    const abstract = input.abstract.trim();
    const row = returnedRow<{ id: string; length: number }>(await this.db.query(
      `UPDATE scientific_sources SET authorized_abstract=$2, rights=COALESCE(NULLIF($3,''), rights)
         WHERE id=$1 RETURNING id, length(authorized_abstract) AS length`,
      [sourceId, abstract, input.rights?.trim() ?? ''],
    ));
    if (!row) throw new NotFoundException();
    await this.auditReview(user.id, sourceId, abstract ? 'source_abstract_set' : 'source_abstract_cleared');
    return { id: row.id, length: Number(row.length) };
  }
  async reviewSource(
    sourceId: string,
    input: ReviewCatalogItemDto,
    user: AuthenticatedUser,
  ) {
    const row = returnedRow<{ id: string; status: string }>(await this.db.query(
      `UPDATE scientific_sources SET review_status=$2,review_note=$3,reviewed_by=$4,reviewed_at=now() WHERE id=$1 RETURNING id,review_status AS status`,
      [sourceId, input.status, input.note ?? '', user.id],
    ));
    if (!row) throw new NotFoundException();
    await this.auditReview(user.id, sourceId, `source_${input.status}`);
    return row;
  }
  private async auditReview(actorId: string, entityId: string, action: string) {
    await this.db.getRepository(AuditEventEntity).insert({
      actorId,
      entityType: 'catalog_review',
      entityId,
      action: action.slice(0, 32),
      revision: null,
    });
  }
  async list(
    user: AuthenticatedUser,
    filters: {
      search?: string;
      family?: string;
      genus?: string;
      localName?: string;
      region?: string;
      hasPhoto?: boolean;
      documented?: boolean;
      source?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ) {
    const values: unknown[] = [];
    const where = [
      user.role === 'collector' ? `s.validation_status='validated'` : 'true',
    ];
    const add = (value: unknown) => {
      values.push(value);
      return `$${values.length}`;
    };
    const search = filters.search?.trim().slice(0, 240);
    if (search) {
      const p = add(`%${search.toLowerCase()}%`);
      where.push(
        `(lower(s.scientific_name) LIKE ${p} OR lower(s.genus) LIKE ${p} OR lower(s.family) LIKE ${p} OR EXISTS(SELECT 1 FROM species_synonyms y WHERE y.species_id=s.id AND lower(y.scientific_name) LIKE ${p}) OR EXISTS(SELECT 1 FROM vernacular_names v WHERE v.species_id=s.id AND lower(v.name) LIKE ${p}))`,
      );
    }
    if (filters.family?.trim())
      where.push(`lower(s.family)=${add(filters.family.trim().toLowerCase())}`);
    if (filters.genus?.trim())
      where.push(`lower(s.genus)=${add(filters.genus.trim().toLowerCase())}`);
    if (filters.localName?.trim())
      where.push(
        `EXISTS(SELECT 1 FROM vernacular_names v WHERE v.species_id=s.id AND lower(v.name) LIKE ${add(`%${filters.localName.trim().toLowerCase()}%`)})`,
      );
    if (filters.region?.trim()) {
      const p = add(`%${filters.region.trim().toLowerCase()}%`);
      where.push(
        `(EXISTS(SELECT 1 FROM vernacular_names v WHERE v.species_id=s.id AND lower(v.region) LIKE ${p}) OR EXISTS(SELECT 1 FROM species_distributions d WHERE d.species_id=s.id AND lower(d.region) LIKE ${p}))`,
      );
    }
    if (filters.hasPhoto)
      where.push(
        `EXISTS(SELECT 1 FROM reference_images i WHERE i.species_id=s.id AND i.validation_status='accepted')`,
      );
    if (filters.documented)
      where.push(
        `EXISTS(SELECT 1 FROM documentary_assertions a WHERE a.species_id=s.id AND a.verification_status='accepted')`,
      );
    if (filters.source?.trim()) where.push(`EXISTS(SELECT 1 FROM taxon_external_identifiers e WHERE e.species_id=s.id AND e.provider=${add(filters.source.trim().toLowerCase())})`);
    if (filters.status?.trim() && user.role !== 'collector') where.push(`s.validation_status=${add(filters.status.trim().toLowerCase())}`);
    const page = Number.isInteger(filters.page) && Number(filters.page) > 0 ? Number(filters.page) : 1;
    const pageSize = Math.min(100, Number.isInteger(filters.pageSize) && Number(filters.pageSize) > 0 ? Number(filters.pageSize) : 30);
    const visibleImage = user.role === 'collector' ? `i.validation_status='accepted'` : 'true';
    const visibleSource = user.role === 'collector' ? `r.review_status='accepted'` : 'true';
    const countRows = await this.db.query<Array<{ total: number }>>(`SELECT count(*)::int total FROM botanical_species s WHERE ${where.join(' AND ')}`, values);
    const limit = add(pageSize), offset = add((page - 1) * pageSize);
    const items = await this.db.query(
      `SELECT s.*,
       COALESCE((SELECT jsonb_build_object('name',v.name,'language',v.language,'region',v.region) FROM vernacular_names v WHERE v.species_id=s.id AND v.verification_level='verified' ORDER BY v.created_at LIMIT 1),'null'::jsonb) AS "primaryLocalName",
       (SELECT count(*)::int FROM reference_images i WHERE i.species_id=s.id AND ${visibleImage}) AS "photoCount",
       (SELECT COALESCE(i.thumbnail_url,i.image_url) FROM reference_images i WHERE i.species_id=s.id AND ${visibleImage} AND COALESCE(i.thumbnail_url,i.image_url) IS NOT NULL ORDER BY (i.validation_status='accepted') DESC,i.acquired_at LIMIT 1) AS "primaryPhotoUrl",
       (SELECT i.validation_status FROM reference_images i WHERE i.species_id=s.id AND ${visibleImage} AND COALESCE(i.thumbnail_url,i.image_url) IS NOT NULL ORDER BY (i.validation_status='accepted') DESC,i.acquired_at LIMIT 1) AS "primaryPhotoStatus",
       (SELECT count(*)::int FROM scientific_sources r JOIN species_sources sr ON sr.source_id=r.id WHERE sr.species_id=s.id AND ${visibleSource}) AS "sourceCount",
       (SELECT count(*)::int FROM documentary_assertions a WHERE a.species_id=s.id AND a.verification_status='accepted') AS "assertionCount",
       EXISTS(SELECT 1 FROM reference_images i WHERE i.species_id=s.id AND i.availability='local_copy' AND i.validation_status='accepted') AS "offlinePhotoAvailable"
       FROM botanical_species s WHERE ${where.join(' AND ')} ORDER BY s.scientific_name LIMIT ${limit} OFFSET ${offset}`,
      values,
    );
    const total = countRows[0]?.total ?? 0;
    return { items, page, pageSize, total, pages: Math.ceil(total / pageSize) };
  }
  async get(id: string, user: AuthenticatedUser) {
    const rows = await this.db.query<Array<Record<string, unknown>>>(
      `SELECT * FROM botanical_species WHERE id=$1`,
      [id],
    );
    const item = rows[0];
    if (
      !item ||
      (user.role === 'collector' && item['validation_status'] !== 'validated')
    )
      throw new NotFoundException();
    if (user.role === 'collector') delete item['validation_note'];
    const [
      synonyms,
      names,
      descriptions,
      images,
      assertions,
      bibliography,
      externalSources,
      observations,
      phytochemistry,
    ] = await Promise.all([
      this.db.query(
        'SELECT * FROM species_synonyms WHERE species_id=$1 ORDER BY scientific_name',
        [id],
      ),
      this.db.query(
        'SELECT * FROM vernacular_names WHERE species_id=$1 ORDER BY verification_level DESC,name',
        [id],
      ),
      this.db.query(
        'SELECT * FROM botanical_descriptions WHERE species_id=$1',
        [id],
      ),
      this.db.query(
        `SELECT * FROM reference_images WHERE species_id=$1 AND ($2<>'collector' OR validation_status='accepted') ORDER BY validation_status,acquired_at`,
        [id, user.role],
      ),
      this.db.query(
        `SELECT a.*,COALESCE(jsonb_agg(jsonb_build_object('id',r.id,'authors',r.authors,'year',r.publication_year,'title',r.title,'journal',r.container_title,'doi',r.doi,'pmid',r.pmid,'url',r.official_url,'type',r.publication_type,'license',r.license,'passage',ar.relevant_passage,'page',ar.relevant_page)) FILTER(WHERE r.id IS NOT NULL),'[]') AS references FROM documentary_assertions a LEFT JOIN assertion_sources ar ON ar.assertion_id=a.id LEFT JOIN scientific_sources r ON r.id=ar.source_id WHERE a.species_id=$1 AND ($2<>'collector' OR a.verification_status='accepted') GROUP BY a.id ORDER BY a.category`,
        [id, user.role],
      ),
      this.db.query(
        `SELECT r.* FROM scientific_sources r JOIN species_sources sr ON sr.source_id=r.id WHERE sr.species_id=$1 AND ($2<>'collector' OR r.review_status='accepted') ORDER BY r.publication_year DESC NULLS LAST,r.title`,
        [id, user.role],
      ),
      this.db.query(
        `SELECT provider,external_id,canonical_url,verified_at FROM taxon_external_identifiers WHERE species_id=$1 ORDER BY provider`,
        [id],
      ),
      this.db.query(
        `SELECT o.id,o.local_name,o.identification_status,o.client_updated_at,s.region,s.locality FROM observations o JOIN surveys s ON s.id=o.survey_id WHERE o.confirmed_species_id=$1 AND o.deleted_at IS NULL AND ($2<>'collector' OR s.owner_id=$3) ORDER BY o.client_updated_at DESC LIMIT 100`,
        [id, user.role, user.id],
      ),
      readPhytochemistry(this.db, [id], ['accepted'], { withPending: true }),
    ]);
    return {
      ...item,
      synonyms,
      vernacularNames: names,
      description: descriptions[0] ?? null,
      images,
      assertions,
      bibliography,
      externalSources,
      observations,
      // Relations plante–métabolite acceptées par un réviseur (J7, ADR-0026), mises en cache avec la fiche.
      phytochemistry: { attribution: LOTUS_ATTRIBUTION, metabolites: phytochemistry.get(id) ?? [] },
    };
  }
  async comparison(id: string, user: AuthenticatedUser) {
    await this.get(id, user);
    const field = await this.db.query<
      Array<{ reported_indication: string; count: string }>
    >(
      `SELECT u.reported_indication,count(*)::text count FROM ethnobotanical_uses u JOIN observations o ON o.id=u.observation_id JOIN surveys s ON s.id=o.survey_id WHERE o.confirmed_species_id=$1 AND o.deleted_at IS NULL AND ($2<>'collector' OR s.owner_id=$3) AND u.reported_indication<>'' GROUP BY u.reported_indication ORDER BY count(*) DESC`,
      [id, user.role, user.id],
    );
    const literature = await this.db.query<
      Array<{ statement: string; category: string; evidence_nature: string }>
    >(
      `SELECT statement,category,evidence_nature FROM documentary_assertions WHERE species_id=$1 AND verification_status='accepted' ORDER BY category`,
      [id],
    );
    return {
      speciesId: id,
      notice:
        'Correspondances documentaires uniquement. Elles ne démontrent ni causalité, ni efficacité, ni toxicité.',
      fieldReports: field,
      literature,
    };
  }
  async coverage() {
    const rows = await this.db.query<Array<Record<string, unknown>>>(
      `SELECT count(*)::int total,count(*) FILTER(WHERE taxonomic_status='accepted')::int taxonomically_verified,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM botanical_descriptions d WHERE d.species_id=s.id AND (d.general_description<>'' OR d.habitat<>'')))::int described,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM reference_images i WHERE i.species_id=s.id AND i.validation_status='accepted'))::int with_authorized_image,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM documentary_assertions a JOIN assertion_sources ar ON ar.assertion_id=a.id WHERE a.species_id=s.id AND a.verification_status='accepted'))::int with_bibliography,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM documentary_assertions a WHERE a.species_id=s.id AND a.verification_status='accepted' AND a.category IN('traditional_use','therapeutic_indication','toxicity','adverse_effect','interaction')))::int with_ethnopharmacology,count(*) FILTER(WHERE validation_status='validated')::int human_validated FROM botanical_species s`,
    );
    return rows[0];
  }
  async create(input: SpeciesDto, user: AuthenticatedUser) {
    try {
      return await this.db.transaction(async (manager) => {
        const entity = await manager.getRepository(BotanicalSpeciesEntity).save(
          manager.getRepository(BotanicalSpeciesEntity).create({
            ...clean(input),
            createdBy: user.id,
            validatedBy:
              input.validationStatus === 'validated' ? user.id : null,
            version: 1,
          }),
        );
        await manager.getRepository(AuditEventEntity).insert({
          actorId: user.id,
          entityType: 'species',
          entityId: entity.id,
          action: 'created',
          revision: 1,
        });
        return entity;
      });
    } catch (error) {
      duplicateSpecies(error);
    }
  }
  async update(id: string, input: SpeciesDto, user: AuthenticatedUser) {
    const repo = this.db.getRepository(BotanicalSpeciesEntity);
    const entity = await repo.findOneBy({ id });
    if (!entity) throw new NotFoundException();
    Object.assign(entity, clean(input), {
      version: entity.version + 1,
      validatedBy:
        input.validationStatus === 'validated' ? user.id : entity.validatedBy,
    });
    try {
      await repo.save(entity);
    } catch (error) {
      duplicateSpecies(error);
    }
    await this.db.getRepository(AuditEventEntity).insert({
      actorId: user.id,
      entityType: 'species',
      entityId: id,
      action: 'updated',
      revision: entity.version,
    });
    return entity;
  }
  /**
   * Décision de validation d'une fiche (ADR-0029). Une fiche validée devient visible des collecteurs, entre dans les
   * paquets hors ligne et ouvre les analyses in silico ; une fiche retirée en sort. Le motif et la date sont gardés
   * sur la fiche, l'audit ne garde que l'auteur, l'action et la révision (ADR-0006).
   */
  async setValidation(id: string, input: SpeciesValidationDto, user: AuthenticatedUser) {
    const note = (input.note ?? '').trim();
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(BotanicalSpeciesEntity);
      const entity = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!entity) throw new NotFoundException();
      if (entity.validationStatus !== input.status || entity.validationNote !== note) {
        entity.validationStatus = input.status;
        entity.validationNote = note;
        // Une remise en brouillon efface l'auteur de la décision : la fiche n'est plus garantie par personne.
        entity.validatedBy = input.status === 'draft' ? null : user.id;
        entity.validatedAt = input.status === 'draft' ? null : new Date();
        entity.version += 1;
        await repo.save(entity);
        await manager.getRepository(AuditEventEntity).insert({
          actorId: user.id,
          entityType: 'species',
          entityId: id,
          action: `validation_${input.status}`,
          revision: entity.version,
        });
      }
      return {
        id: entity.id,
        validationStatus: entity.validationStatus,
        validationNote: entity.validationNote,
        validatedBy: entity.validatedBy,
        validatedAt: entity.validatedAt,
        version: entity.version,
      };
    });
  }
  async import(items: SpeciesDto[], user: AuthenticatedUser) {
    if (!items.length || items.length > 1000)
      throw new BadRequestException('Transport batch must contain 1 to 1000 species');
    const created = [];
    for (const item of items) created.push(await this.create(item, user));
    return { created: created.length, ids: created.map((x) => x.id) };
  }
}
function clean(input: SpeciesDto) {
  const morphology = Object.entries(input.morphologicalFeatures);
  if (
    morphology.length > 100 ||
    morphology.some(
      ([key, value]) =>
        !key.trim() ||
        key.length > 120 ||
        typeof value !== 'string' ||
        value.length > 2000,
    )
  )
    throw new BadRequestException('Invalid morphological features');
  return {
    ...input,
    scientificName: input.scientificName.trim(),
    genus: input.genus.trim(),
    family: input.family.trim(),
    validationStatus: input.validationStatus ?? 'draft',
    synonyms: [...new Set(input.synonyms.map((x) => x.trim()).filter(Boolean))],
    localNames: input.localNames.map((x) => ({
      language: x.language.trim(),
      name: x.name.trim(),
    })),
    morphologicalFeatures: Object.fromEntries(
      morphology.map(([key, value]) => [key.trim(), value.trim()]),
    ),
    referencePhotos: input.referencePhotos.map((x) => ({
      url: x.url.trim(),
      license: x.license.trim(),
      attribution: x.attribution.trim(),
    })),
    scientificReferences: input.scientificReferences.map((x) => ({
      title: x.title.trim(),
      url: x.url.trim(),
    })),
  };
}
function duplicateSpecies(error: unknown): never {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
    throw new ConflictException(
      'An active species with this scientific name already exists',
    );
  throw error;
}
