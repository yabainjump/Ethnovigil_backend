import { createHash, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/app.setup.js';
import { UserEntity } from '../src/database/entities.js';
import { databaseOptions } from '../src/database/database.options.js';
import { hashPassword } from '../src/users/password.js';

const E2E_SCHEMA = 'ethnovigil_e2e';

async function prepareIsolatedDatabase(): Promise<string> {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const baseUrl =
    process.env['E2E_DATABASE_URL'] ?? process.env['DATABASE_URL'];
  if (!baseUrl)
    throw new Error(
      'DATABASE_URL or E2E_DATABASE_URL is required for E2E tests',
    );
  const base = new URL(baseUrl);
  const bootstrap = new DataSource(databaseOptions(base.toString(), false));
  await bootstrap.initialize();
  try {
    await bootstrap.query(
      `CREATE SCHEMA IF NOT EXISTS ${E2E_SCHEMA} AUTHORIZATION CURRENT_USER`,
    );
  } finally {
    await bootstrap.destroy();
  }
  base.searchParams.set('options', `-c search_path=${E2E_SCHEMA}`);
  const isolatedUrl = base.toString();
  const migrator = new DataSource(databaseOptions(isolatedUrl, false));
  await migrator.initialize();
  try {
    await migrator.runMigrations();
  } finally {
    await migrator.destroy();
  }
  return isolatedUrl;
}

describe('EthnoVigil API (e2e)', () => {
  let app: NestFastifyApplication;
  let dataSource: DataSource;
  let token: string;
  let otherToken: string;
  let reviewerToken: string;
  let adminToken: string;
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const reviewerId = randomUUID();
  const adminId = randomUUID();
  const surveyId = randomUUID();
  const observationId = randomUUID();
  const now = '2026-10-27T10:00:00.000Z';

  beforeAll(async () => {
    const isolatedDatabaseUrl = await prepareIsolatedDatabase();
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DATABASE_URL: isolatedDatabaseUrl,
      DATABASE_SSL: 'false',
      JWT_SECRET: 'e2e-jwt-secret-that-is-at-least-32-characters',
      JWT_EXPIRES_IN_SECONDS: '900',
      CORS_ORIGINS: 'http://localhost:8100',
      MEDIA_STORAGE_PATH: '../.local/e2e-media',
      // Aucune clé d'IA pendant la recette : sans cela, la suite emprunte celle du `.env` de la machine et un test
      // peut déclencher un appel distant réel et facturé. Relevé le 12 décembre 2026, le jour où une clé a été
      // posée : la recette, qui comptait sur son absence, a changé de comportement d'elle-même.
      ANTHROPIC_API_KEY: '',
      OPENROUTER_API_KEY: '',
    });
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    configureApplication(app, {
      host: '127.0.0.1',
      port: 3000,
      nodeEnv: 'test',
      corsOrigins: ['http://localhost:8100'],
      databaseUrl: process.env['DATABASE_URL']!,
      databaseSsl: false,
      jwtSecret: process.env['JWT_SECRET']!,
      jwtExpiresInSeconds: 900,
      mediaStoragePath: process.env['MEDIA_STORAGE_PATH']!,
      ncbiTool: 'ethnovigil-e2e',
      scientificRequestDelayMs: 0,
      scientificEnrichmentBatchMax: 50,
      scientificProviders: ['gbif', 'inaturalist', 'europe_pmc', 'pubmed', 'crossref'],
      // J10 (ADR-0034) : aucune clé en recette, donc aucun appel distant ne peut partir d'ici.
      aiProvider: 'anthropic',
      aiModel: 'claude-opus-5-5',
      aiTimeoutMs: 120_000,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    dataSource = app.get(DataSource);
    const [{ current_schema: currentSchema }] = await dataSource.query(
      'SELECT current_schema()',
    );
    if (currentSchema !== E2E_SCHEMA) {
      throw new Error(
        `Refusing destructive E2E setup outside the ${E2E_SCHEMA} schema`,
      );
    }
    await dataSource.query(
      'TRUNCATE ai_dataset_assets, identification_proposals, botanical_species, accreditations, sync_conflicts, sync_changes, sync_operations, audit_events, botanical_photos, observation_locations, information_sources, ethnobotanical_uses, observations, surveys, user_profiles, users CASCADE',
    );
    await dataSource.getRepository(UserEntity).insert({
      id: userId,
      email: 'collector@example.test',
      displayName: 'Collector Test',
      role: 'collector',
      active: true,
      passwordHash: await hashPassword('correct horse battery staple'),
    });
    await dataSource.getRepository(UserEntity).insert({
      id: otherUserId,
      email: 'other@example.test',
      displayName: 'Other Collector',
      role: 'collector',
      active: true,
      passwordHash: await hashPassword('another correct horse battery'),
    });
    await dataSource
      .getRepository(UserEntity)
      .insert({
        id: reviewerId,
        email: 'reviewer@example.test',
        displayName: 'Reviewer Test',
        role: 'reviewer',
        active: true,
        passwordHash: await hashPassword('reviewer correct horse battery'),
      });
    await dataSource
      .getRepository(UserEntity)
      .insert({
        id: adminId,
        email: 'admin@example.test',
        displayName: 'Admin Test',
        role: 'admin',
        active: true,
        passwordHash: await hashPassword('admin correct horse battery'),
      });
  }, 30_000);

  afterAll(async () => {
    if (app) await app.close();
  });

  it('keeps health public and sanitizes unknown-route errors', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe('ok'));
    const response = await request(app.getHttpServer())
      .get('/api/unknown?respondent=private')
      .expect(404);
    expect(response.body.path).toBe('/api/unknown');
    expect(JSON.stringify(response.body)).not.toContain('private');
  });

  it('requires authentication and rejects invalid credentials', async () => {
    await request(app.getHttpServer()).get('/api/v1/surveys').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'collector@example.test',
        password: 'wrong password',
      })
      .expect(401);
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'collector@example.test',
        password: 'correct horse battery staple',
      })
      .expect(200);
    token = response.body.accessToken as string;
    expect(token).toBeTruthy();
    expect(response.body).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    const otherResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'other@example.test',
        password: 'another correct horse battery',
      })
      .expect(200);
    otherToken = otherResponse.body.accessToken as string;
    reviewerToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'reviewer@example.test',
          password: 'reviewer correct horse battery',
        })
        .expect(200)
    ).body.accessToken as string;
    adminToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          identifier: 'admin@example.test',
          password: 'admin correct horse battery',
        })
        .expect(200)
    ).body.accessToken as string;
  });

  it('registers a phone collector, prevents duplication and updates only their profile', async () => {
    const registration = {
      givenName: 'Aline',
      familyName: 'Recette',
      phoneE164: '+237690123456',
      password: 'Terrain-Securise-2026!',
      termsAccepted: true,
    };
    const created = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(registration)
      .expect(201);
    const registrationToken = created.body.accessToken as string;
    expect(registrationToken).toBeTruthy();
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(registration)
      .expect(409)
      .expect(({ body }) =>
        expect(body.message).toBe('Registration unavailable'),
      );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${registrationToken}`)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          phoneE164: '+237690123456',
          displayName: 'Aline Recette',
          role: 'collector',
        }),
      );
    const profile = {
      givenName: 'Aline',
      familyName: 'Recette',
      academicTitle: '',
      institution: 'Institut de test',
      department: '',
      professionalEmail: '',
      primaryRegion: 'Centre',
      secondaryRegions: ['Littoral'],
      officialLanguages: ['Français'],
      localLanguages: ['Ewondo'],
      expertiseDomains: ['Ethnobotanique'],
      emergencyContact: '',
    };
    await request(app.getHttpServer())
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${registrationToken}`)
      .send(profile)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          institution: 'Institut de test',
          professionalStatus: 'unverified',
          role: 'collector',
        }),
      );
    const avatar = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x45, 0x56, 0x2d, 0x41, 0x56, 0x41, 0x54, 0x41,
      0x52,
    ]);
    await request(app.getHttpServer())
      .put('/api/v1/users/me/profile/photo')
      .set('Authorization', `Bearer ${registrationToken}`)
      .set('Content-Type', 'image/png')
      .send(avatar)
      .expect(204);
    const downloadedAvatar = await request(app.getHttpServer())
      .get('/api/v1/users/me/profile/photo')
      .set('Authorization', `Bearer ${registrationToken}`)
      .expect(200);
    expect(downloadedAvatar.body as Buffer).toEqual(avatar);
    await request(app.getHttpServer())
      .post('/api/v1/users/me/password')
      .set('Authorization', `Bearer ${registrationToken}`)
      .send({
        currentPassword: registration.password,
        newPassword: 'Nouveau-Terrain-2026!',
      })
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: registration.phoneE164,
        password: 'Nouveau-Terrain-2026!',
      })
      .expect(200);
    const [{ count }] = await dataSource.query(
      'SELECT COUNT(*)::int AS count FROM audit_events WHERE actor_id = (SELECT id FROM users WHERE phone_e164 = $1)',
      [registration.phoneE164],
    );
    expect(count).toBe(4);
  });

  // Régression : les comptes créés par `npm run user:create` n'ont pas de ligne
  // user_profiles, et l'envoi de la photo de profil échouait alors en 500.
  it('accepts a profile photo from an account that has no profile row yet', async () => {
    const [{ count: before }] = await dataSource.query(
      'SELECT COUNT(*)::int AS count FROM user_profiles WHERE user_id = $1',
      [adminId],
    );
    expect(before).toBe(0);
    await request(app.getHttpServer())
      .get('/api/v1/users/me/profile/photo')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    const avatar = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x41, 0x44, 0x4d, 0x49, 0x4e,
    ]);
    await request(app.getHttpServer())
      .put('/api/v1/users/me/profile/photo')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'image/png')
      .send(avatar)
      .expect(204);
    const downloaded = await request(app.getHttpServer())
      .get('/api/v1/users/me/profile/photo')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(downloaded.body as Buffer).toEqual(avatar);
    await request(app.getHttpServer())
      .get('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.profilePhotoAvailable).toBe(true));
  });

  it('submits a private accreditation and requires an authorized documented review', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/accreditations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        issuingBody: 'Organisme de recette',
        type: 'Autorisation fictive',
        referenceNumber: 'TEST-001',
      })
      .expect(201);
    const id = created.body.id as string;
    await request(app.getHttpServer())
      .put(`/api/v1/accreditations/${id}/document`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/pdf')
      .send(Buffer.from('%PDF-1.4 fictive'))
      .expect(204);
    await request(app.getHttpServer())
      .get('/api/v1/accreditations/queue')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/accreditations/queue')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200)
      .expect(({ body }) =>
        expect(body.some((item: { id: string }) => item.id === id)).toBe(true),
      );
    await request(app.getHttpServer())
      .patch(`/api/v1/accreditations/${id}/review`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({
        status: 'verified',
        reviewNote: 'Justificatif fictif contrôlé en recette.',
      })
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe('verified'));
  });

  it('validates, creates, reads and revision-checks a survey', async () => {
    const survey = {
      id: surveyId,
      code: 'ENQ-2026-AB12CD34',
      title: 'Inventaire test',
      investigatorName: 'Collector Test',
      region: 'Centre',
      department: '',
      subdivision: '',
      locality: 'Yaoundé',
      objective: '',
      generalNotes: '',
      status: 'draft',
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    await request(app.getHttpServer())
      .post('/api/v1/surveys')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...survey, unexpected: 'rejected' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/surveys')
      .set('Authorization', `Bearer ${token}`)
      .send(survey)
      .expect(201)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          id: surveyId,
          ownerId: userId,
          revision: 1,
        }),
      );
    await request(app.getHttpServer())
      .get('/api/v1/surveys')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
    await request(app.getHttpServer())
      .patch(`/api/v1/surveys/${surveyId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedRevision: 1,
        updatedAt: '2026-10-27T10:01:00.000Z',
        title: 'Inventaire révisé',
      })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({ title: 'Inventaire révisé', revision: 2 }),
      );
    await request(app.getHttpServer())
      .patch(`/api/v1/surveys/${surveyId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedRevision: 1,
        updatedAt: '2026-10-27T10:02:00.000Z',
        title: 'Écrasement',
      })
      .expect(409);
  });

  it('isolates a collector from another collector survey', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/surveys')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(0));
    await request(app.getHttpServer())
      .get(`/api/v1/surveys/${surveyId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);
  });

  it('creates and reloads a relational observation with use, source and GPS', async () => {
    const payload = {
      id: observationId,
      createdAt: now,
      updatedAt: now,
      localName: 'Neem',
      localNameLanguage: '',
      presumedScientificName: 'Azadirachta indica',
      botanicalFamily: 'Meliaceae',
      otherLocalNames: [],
      identificationCertainty: 'high',
      identificationStatus: 'confirmed',
      identificationNotes: '',
      lifeForm: 'tree',
      generalDescription: '',
      leavesDescription: '',
      flowersDescription: '',
      fruitsDescription: '',
      barkOrStemDescription: '',
      rootsDescription: '',
      observedHabitat: '',
      plantCondition: '',
      additionalNotes: '',
      uses: [
        {
          id: randomUUID(),
          category: 'medicinal',
          reportedIndication: 'Test',
          plantPart: 'leaf',
          reportedPreparation: '',
          reportedAdministration: '',
          reportedFrequency: '',
          reportedPrecautions: '',
          notes: '',
        },
      ],
      sources: [
        {
          id: randomUUID(),
          type: 'direct-observation',
          respondentAlias: '',
          collectedAt: now,
          consent: 'not-applicable',
          provenanceNotes: '',
        },
      ],
      location: {
        latitude: 3.848,
        longitude: 11.502,
        accuracy: 10,
        capturedAt: now,
        acquisitionMode: 'automatic',
        notes: '',
      },
    };
    await request(app.getHttpServer())
      .post(`/api/v1/surveys/${surveyId}/observations`)
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          id: observationId,
          surveyId,
          revision: 1,
        });
        expect(body.uses).toHaveLength(1);
        expect(body.sources).toHaveLength(1);
        expect(body.location.latitude).toBe(3.848);
      });
    await request(app.getHttpServer())
      .get(`/api/v1/surveys/${surveyId}/observations`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
  });

  it('catalogues a controlled species and traces human identification validation', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/species')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(403);
    const speciesPayload = {
      scientificName: 'Species testensis',
      genus: 'Species',
      family: 'Testaceae',
      taxonomicAuthor: '',
      synonyms: [],
      localNames: [],
      description: 'Taxon fictif réservé aux tests.',
      morphologicalFeatures: {},
      referencePhotos: [],
      scientificReferences: [],
      validationStatus: 'validated',
    };
    const species = await request(app.getHttpServer())
      .post('/api/v1/species')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(speciesPayload)
      .expect(201);
    const speciesId = species.body.id as string;
    await request(app.getHttpServer())
      .get('/api/v1/species?search=testensis')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toHaveLength(1);
        expect(body).toMatchObject({ page: 1, pageSize: 30, total: 1, pages: 1 });
      });
    const proposal = await request(app.getHttpServer())
      .post(`/api/v1/identifications/observations/${observationId}/proposals`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        speciesId,
        proposedName: 'Species testensis',
        notes: 'Proposition fictive.',
      })
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/v1/identifications/queue')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200)
      .expect(({ body }) =>
        expect(
          body.some((item: { id: string }) => item.id === proposal.body.id),
        ).toBe(true),
      );
    await request(app.getHttpServer())
      .patch(`/api/v1/identifications/${proposal.body.id}/decision`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({
        status: 'confirmed',
        speciesId,
        reason: 'Caractères fictifs concordants pour la recette.',
      })
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe('confirmed'));
    const photoId = randomUUID();
    const content = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x41, 0x49, 0x2d, 0x44, 0x41, 0x54, 0x41,
    ]);
    const metadata = {
      id: photoId,
      type: 'leaf',
      mimeType: 'image/jpeg',
      size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      createdAt: now,
      caption: 'Dataset fictif',
    };
    const photoBase = `/api/v1/observations/${observationId}/photos`;
    await request(app.getHttpServer())
      .post(photoBase)
      .set('Authorization', `Bearer ${token}`)
      .send(metadata)
      .expect(201);
    await request(app.getHttpServer())
      .put(`${photoBase}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg')
      .send(content)
      .expect(200);
    const asset = await request(app.getHttpServer())
      .post('/api/v1/ai/dataset/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        photoId,
        speciesId,
        license: 'Licence de recette',
        consentBasis: 'Consentement fictif de recette',
        datasetVersion: 'test-v1',
      })
      .expect(201);
    expect(['train', 'validation', 'test']).toContain(asset.body.datasetSplit);
    await request(app.getHttpServer())
      .patch(`/api/v1/ai/dataset/assets/${asset.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ qualityStatus: 'accepted' })
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/ai/dataset/manifest?version=test-v1')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.assets).toHaveLength(1));
    await request(app.getHttpServer())
      .post('/api/v1/ai/predict')
      .set('Authorization', `Bearer ${token}`)
      .send({ photoId })
      .expect(503);
  });

  it('lets a reviewer validate, reset and retire a species, audited, and hides drafts from collectors (ADR-0029)', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/v1/species')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        scientificName: 'Validatio fictiva',
        genus: 'Validatio',
        family: 'Testaceae',
        taxonomicAuthor: '',
        synonyms: [],
        localNames: [],
        description: 'Taxon fictif réservé aux tests de validation.',
        morphologicalFeatures: {},
        referencePhotos: [],
        scientificReferences: [],
      })
      .expect(201);
    const id = created.body.id as string;
    const validation = `/api/v1/species/${id}/validation`;
    // Un brouillon n'existe pas pour un collecteur, qui ne peut pas non plus le valider.
    await request(server).get(`/api/v1/species/${id}`).set('Authorization', `Bearer ${token}`).expect(404);
    await request(server).patch(validation).set('Authorization', `Bearer ${token}`).send({ status: 'validated' }).expect(403);
    await request(server).patch(validation).send({ status: 'validated' }).expect(401);
    // Entrées bornées.
    await request(server).patch(validation).set('Authorization', `Bearer ${reviewerToken}`).send({ status: 'approved' }).expect(400);
    await request(server).patch(validation).set('Authorization', `Bearer ${reviewerToken}`).send({ status: 'validated', note: 'x'.repeat(1001) }).expect(400);
    await request(server).patch(`/api/v1/species/${randomUUID()}/validation`).set('Authorization', `Bearer ${reviewerToken}`).send({ status: 'validated' }).expect(404);

    const validated = await request(server)
      .patch(validation)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({ status: 'validated', note: '  Contrôlé sur le référentiel GBIF.  ' })
      .expect(200);
    expect(validated.body).toMatchObject({ id, validationStatus: 'validated', validationNote: 'Contrôlé sur le référentiel GBIF.', validatedBy: reviewerId, version: 2 });
    expect(validated.body.validatedAt).toBeTruthy();
    // La même décision rejouée ne crée ni révision ni audit.
    await request(server).patch(validation).set('Authorization', `Bearer ${reviewerToken}`).send({ status: 'validated', note: 'Contrôlé sur le référentiel GBIF.' }).expect(200)
      .expect(({ body }) => expect(body.version).toBe(2));
    // Le collecteur voit désormais la fiche, sans le motif échangé entre réviseurs.
    await request(server).get(`/api/v1/species/${id}`).set('Authorization', `Bearer ${token}`).expect(200)
      .expect(({ body }) => { expect(body.validation_status).toBe('validated'); expect(body).not.toHaveProperty('validation_note'); });
    await request(server).get(`/api/v1/species/${id}`).set('Authorization', `Bearer ${reviewerToken}`).expect(200)
      .expect(({ body }) => expect(body.validation_note).toBe('Contrôlé sur le référentiel GBIF.'));

    // Remise en brouillon : plus personne ne garantit la fiche.
    await request(server).patch(validation).set('Authorization', `Bearer ${adminToken}`).send({ status: 'draft' }).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ validationStatus: 'draft', validatedBy: null, validatedAt: null, validationNote: '', version: 3 }));
    await request(server).get(`/api/v1/species/${id}`).set('Authorization', `Bearer ${token}`).expect(404);
    // Retrait motivé.
    await request(server).patch(validation).set('Authorization', `Bearer ${reviewerToken}`).send({ status: 'retired', note: 'Doublon d’une autre fiche.' }).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ validationStatus: 'retired', validatedBy: reviewerId, version: 4 }));
    await request(server).get(`/api/v1/species/${id}`).set('Authorization', `Bearer ${token}`).expect(404);

    const audit = await dataSource.query<Array<{ action: string; actor_id: string; revision: number }>>(
      `SELECT action, actor_id, revision FROM audit_events WHERE entity_type = 'species' AND entity_id = $1 AND action LIKE 'validation_%' ORDER BY revision`, [id]);
    expect(audit).toEqual([
      { action: 'validation_validated', actor_id: reviewerId, revision: 2 },
      { action: 'validation_draft', actor_id: expect.any(String), revision: 3 },
      { action: 'validation_retired', actor_id: reviewerId, revision: 4 },
    ]);
  });

  it('produces, archives and validates a species report for reviewers only (J8.1, ADR-0030)', async () => {
    const server = app.getHttpServer();
    // Supertest annonce son propre `Response` au parseur, alors qu'il lui passe le flux HTTP brut ;
    // on garde donc le type attendu, dont `Stream` fournit déjà les événements que l'on écoute.
    const binary = (res: SupertestResponse, callback: (error: Error | null, body: Buffer) => void) => {
      const chunks: Buffer[] = []; res.on('data', (chunk: Buffer) => chunks.push(chunk)); res.on('end', () => callback(null, Buffer.concat(chunks)));
    };
    const species = (scientificName: string, validationStatus: 'draft' | 'validated') => request(server).post('/api/v1/species')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scientificName, genus: scientificName.split(' ')[0], family: 'Testaceae', taxonomicAuthor: 'Test', synonyms: [], localNames: [],
        description: 'Taxon fictif réservé aux tests de rapport.', morphologicalFeatures: {}, referencePhotos: [], scientificReferences: [], validationStatus })
      .expect(201);
    const draftId = (await species('Rapportia provisoria', 'draft')).body.id as string;
    const id = (await species('Rapportia validata', 'validated')).body.id as string;

    // Réservé aux réviseurs et à l'administrateur ; une fiche en brouillon n'a pas de rapport.
    await request(server).get(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${token}`).expect(403);
    await request(server).post(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${token}`).expect(403);
    await request(server).post(`/api/v1/species/${id}/reports`).expect(401);
    await request(server).post(`/api/v1/species/${draftId}/reports`).set('Authorization', `Bearer ${reviewerToken}`).expect(400);
    await request(server).post(`/api/v1/species/${randomUUID()}/reports`).set('Authorization', `Bearer ${reviewerToken}`).expect(404);

    const first = await request(server).post(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${reviewerToken}`).expect(201);
    expect(first.body).toMatchObject({ version: 1, status: 'draft', generatedBy: 'Reviewer Test', reviewedAt: null, format: 'ethnovigil-rapport-2',
      summary: { observations: 0, manifestations: 0, metabolites: 0, predictions: 0 } });
    expect(first.body.dataSha256).toMatch(/^[0-9a-f]{64}$/);
    const reportId = first.body.id as string;

    const pdf = await request(server).get(`/api/v1/reports/${reportId}/pdf`).set('Authorization', `Bearer ${reviewerToken}`).buffer(true).parse(binary).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('rapport-rapportia-validata-v1-brouillon.pdf');
    expect(pdf.headers['etag']).toBe(`"sha256-${first.body.pdf.sha256}"`);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect(createHash('sha256').update(pdf.body as Buffer).digest('hex')).toBe(first.body.pdf.sha256);
    const csv = await request(server).get(`/api/v1/reports/${reportId}/csv`).set('Authorization', `Bearer ${reviewerToken}`).buffer(true).parse(binary).expect(200);
    const csvText = (csv.body as Buffer).toString('utf8');
    expect(csvText.startsWith('﻿"Rubrique";"Nature"')).toBe(true);
    expect(csvText).toContain('Brouillon — non validé par un réviseur');
    await request(server).get(`/api/v1/reports/${reportId}/pdf`).set('Authorization', `Bearer ${token}`).expect(403);

    // Validation : mêmes données, nouveau rendu avec le tampon ; ensuite, la version ne change plus.
    await request(server).patch(`/api/v1/reports/${reportId}/review`).set('Authorization', `Bearer ${reviewerToken}`).send({ decision: 'approved' }).expect(400);
    const validated = await request(server).patch(`/api/v1/reports/${reportId}/review`).set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'validated', note: 'Relu et conforme.' }).expect(200);
    expect(validated.body).toMatchObject({ status: 'validated', reviewNote: 'Relu et conforme.', dataSha256: first.body.dataSha256 });
    expect(validated.body.reviewedAt).toBeTruthy();
    expect(validated.body.pdf.sha256).not.toBe(first.body.pdf.sha256);
    await request(server).patch(`/api/v1/reports/${reportId}/review`).set('Authorization', `Bearer ${reviewerToken}`).send({ decision: 'rejected' }).expect(409);
    const validatedCsv = await request(server).get(`/api/v1/reports/${reportId}/csv`).set('Authorization', `Bearer ${reviewerToken}`).buffer(true).parse(binary).expect(200);
    expect((validatedCsv.body as Buffer).toString('utf8')).toContain('Validé par');

    const second = await request(server).post(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${adminToken}`).expect(201);
    expect(second.body.version).toBe(2);
    await request(server).get(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${reviewerToken}`).expect(200)
      .expect(({ body }) => expect(body.map((item: { version: number; status: string }) => [item.version, item.status])).toEqual([[2, 'draft'], [1, 'validated']]));
    // --- J10, second livrable (ADR-0034, points 10 et 14) : la rubrique 8 n'est écrite qu'après validation ---
    const csvOf = async (report: string) => ((await request(server).get(`/api/v1/reports/${report}/csv`)
      .set('Authorization', `Bearer ${reviewerToken}`).buffer(true).parse(binary).expect(200)).body as Buffer).toString('utf8');
    const secondId = second.body.id as string;
    expect(await csvOf(secondId)).toContain('Non réalisée : aucune synthèse validée par un réviseur');

    // Sans clé d'IA, aucune synthèse ne peut être produite en recette : la route le dit, et la ligne qui suit est
    // posée à la main. Ce que ce bloc vérifie est la décision du réviseur et l'entrée dans le rapport, pas l'appel
    // distant, qui est couvert sans réseau par `ai-synthesis-write.spec.ts`.
    await request(server).post('/api/v1/ai/syntheses').set('Authorization', `Bearer ${token}`).send({ speciesId: id }).expect(403);
    await request(server).post('/api/v1/ai/syntheses').set('Authorization', `Bearer ${reviewerToken}`).send({}).expect(400);
    await request(server).post('/api/v1/ai/syntheses').set('Authorization', `Bearer ${reviewerToken}`).send({ speciesId: id }).expect(503);
    await request(server).get(`/api/v1/ai/syntheses/species/${id}`).set('Authorization', `Bearer ${token}`).expect(403);
    await request(server).get(`/api/v1/ai/syntheses/species/${id}`).set('Authorization', `Bearer ${reviewerToken}`).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ available: false, runs: [], current: null }));

    const [{ id: requesterId }] = await dataSource.query<Array<{ id: string }>>(`SELECT id FROM users WHERE role = 'reviewer' LIMIT 1`);
    const sections = JSON.stringify([{ section: 'traditional', text: 'Les affirmations validées rapportent un usage traditionnel de cette plante.', quotedPassages: ['usage traditionnel'] }]);
    const coverage = JSON.stringify({ covered: [{ category: 'traditional_use', count: 3 }], missing: ['interaction'] });
    const [{ id: synthesisId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO ai_syntheses (species_id, status, provider, model, model_version, input_sha256, input_chars,
         sections, coverage, assertion_count, requested_by)
       VALUES ($1, 'completed', 'anthropic', 'claude-opus-5-5', 'claude-opus-5-5', $2, 1200, $3::jsonb, $4::jsonb, 3, $5)
       RETURNING id`,
      [id, 'e'.repeat(64), sections, coverage, requesterId]);

    // La base refuse une décision sans auteur ni date : une synthèse ne peut pas devenir acceptée par accident.
    await expect(dataSource.query(
      `UPDATE ai_syntheses SET review_status = 'accepted' WHERE id = $1`, [synthesisId],
    )).rejects.toThrow(/ai_syntheses_review_complete/);

    const decide = (actor: string, body: object) => request(server).put(`/api/v1/ai/syntheses/${synthesisId}/review`)
      .set('Authorization', `Bearer ${actor}`).send(body);
    await decide(token, { decision: 'accepted' }).expect(403);
    await decide(reviewerToken, { decision: 'approved' }).expect(400);
    await request(server).put(`/api/v1/ai/syntheses/${randomUUID()}/review`)
      .set('Authorization', `Bearer ${reviewerToken}`).send({ decision: 'accepted' }).expect(404);
    await decide(reviewerToken, { decision: 'accepted', note: 'Relu, fidèle aux affirmations.' }).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ reviewStatus: 'accepted' }));
    // Une synthèse déjà tranchée ne se retranche pas : refaire la synthèse est une nouvelle exécution.
    await decide(reviewerToken, { decision: 'rejected' }).expect(400);
    const [{ count: synthesisAudits }] = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'ai_synthesis' AND entity_id = $1 AND action = 'synthesis_accepted'`,
      [synthesisId]);
    expect(synthesisAudits).toBe(1);

    // Un rapport produit maintenant porte la synthèse ; celui qui existait déjà n'est pas altéré (point 14).
    const third = await request(server).post(`/api/v1/species/${id}/reports`).set('Authorization', `Bearer ${reviewerToken}`).expect(201);
    expect(third.body).toMatchObject({ version: 3, summary: { synthesisSections: 1 } });
    const thirdCsv = await csvOf(third.body.id as string);
    expect(thirdCsv).toContain('Les affirmations validées rapportent un usage traditionnel de cette plante.');
    expect(thirdCsv).toContain('"Usages rapportés"');
    expect(thirdCsv).toContain('claude-opus-5-5');
    expect(thirdCsv).not.toContain('Non réalisée : aucune synthèse validée par un réviseur');
    // Le garde-fou reste dans `ai_syntheses` : le rapport porte le texte validé, pas la mécanique du filtrage.
    expect(thirdCsv).not.toContain('quotedPassages');
    expect(await csvOf(secondId)).toContain('Non réalisée : aucune synthèse validée par un réviseur');

    await request(server).get(`/api/v1/reports/${randomUUID()}/pdf`).set('Authorization', `Bearer ${reviewerToken}`).expect(404);

    const audit = await dataSource.query<Array<{ action: string; count: number }>>(
      `SELECT action, count(*)::int AS count FROM audit_events WHERE entity_type = 'species_report' AND entity_id = ANY($1::uuid[]) GROUP BY action ORDER BY action`,
      [[reportId, second.body.id]]);
    expect(audit).toEqual([{ action: 'report_generated', count: 2 }, { action: 'report_validated', count: 1 }]);
  }, 60_000);

  it('keeps imported scientific metadata pending until a documented human review', async () => {
    const importId = randomUUID(),
      itemId = randomUUID();
    await dataSource.query(
      `INSERT INTO scientific_imports(id,fingerprint,requested_by,status,providers,requested_names,processed_count,completed_at) VALUES($1,$2,$3,'review_pending',$4,$5,1,now())`,
      [
        importId,
        createHash('sha256').update(importId).digest('hex'),
        adminId,
        JSON.stringify(['gbif', 'europe_pmc']),
        JSON.stringify(['Catalogus testensis']),
      ],
    );
    const candidate = {
      gbif: {
        canonicalName: 'Catalogus testensis',
        scientificName: 'Catalogus testensis A.Test',
        genus: 'Catalogus',
        family: 'Testaceae',
        rank: 'SPECIES',
        status: 'ACCEPTED',
        usageKey: 999999,
        sourceUrl: 'https://www.gbif.org/species/999999',
        cameroonOccurrenceCount: 1,
      },
      synonyms: [],
      images: [{
        externalId: 'File:Catalogus_testensis.jpg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Catalogus_testensis.jpg',
        imageUrl: 'https://upload.wikimedia.org/catalogus-testensis.jpg',
        thumbnailUrl: 'https://upload.wikimedia.org/catalogus-testensis-thumb.jpg',
        creator: 'A. Test',
        license: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        attribution: 'A. Test / Wikimedia Commons',
        mimeType: 'image/jpeg',
        byteSize: 1024,
        sourceSha1: '1234567890abcdef',
        retrievedAt: new Date().toISOString(),
        viewType: 'whole_plant',
      }],
      literature: [
        {
          provider: 'europe_pmc',
          externalId: 'TEST-999',
          authors: 'A. Test',
          year: 2026,
          title: 'Test metadata only',
          containerTitle: 'Test Journal',
          doi: '',
          pmid: 'TEST-999',
          officialUrl: 'https://europepmc.org/article/MED/TEST-999',
          publicationType: 'journal article',
          rights: 'Metadata only',
          license: '',
        },
      ],
    };
    await dataSource.query(
      `INSERT INTO scientific_import_items(id,import_id,requested_name,normalized_name,status,candidate_payload) VALUES($1,$2,$3,$3,'pending',$4)`,
      [itemId, importId, 'Catalogus testensis', JSON.stringify(candidate)],
    );
    await request(app.getHttpServer())
      .get('/api/v1/scientific-imports/items')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    const reviewed = await request(app.getHttpServer())
      .patch(`/api/v1/scientific-imports/items/${itemId}`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({
        decision: 'accepted',
        note: 'Taxonomie et provenance contrôlées pour la recette.',
      })
      .expect(200);
    expect(reviewed.body.status).toBe('accepted');
    await request(app.getHttpServer())
      .get('/api/v1/species?search=Catalogus')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toHaveLength(0);
        expect(body.total).toBe(0);
      });
    await request(app.getHttpServer())
      .get(`/api/v1/species/${reviewed.body.speciesId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.validation_status).toBe('draft');
        expect(body.images).toHaveLength(1);
        expect(body.images[0]).toMatchObject({
          source_provider: 'wikimedia_commons',
          validation_status: 'pending',
        });
        expect(body.externalSources).toEqual(expect.arrayContaining([
          expect.objectContaining({ provider: 'gbif', external_id: '999999' }),
        ]));
        expect(body.bibliography).toHaveLength(1);
        expect(body.bibliography[0].provider).toBe('europe_pmc');
        expect(body.bibliography[0].review_status).toBe('pending');
      });
  });

  it('paginates import candidates and batch-accepts only exact pending matches as drafts', async () => {
    const importId = randomUUID();
    await dataSource.query(
      `INSERT INTO scientific_imports(id,fingerprint,requested_by,status,providers,requested_names,processed_count,completed_at) VALUES($1,$2,$3,'review_pending',$4,$5,3,now())`,
      [
        importId,
        createHash('sha256').update(importId).digest('hex'),
        adminId,
        JSON.stringify(['gbif']),
        JSON.stringify(['Batchus alpha', 'Batchus beta', 'Batchus incertus']),
      ],
    );
    const candidate = (name: string, usageKey: number) => ({
      gbif: {
        canonicalName: name,
        scientificName: name,
        genus: 'Batchus',
        family: 'Testaceae',
        rank: 'SPECIES',
        status: 'ACCEPTED',
        usageKey,
        sourceUrl: `https://www.gbif.org/species/${usageKey}`,
      },
      synonyms: [], images: [], literature: usageKey === 900001 ? [{
        provider: 'europe_pmc',
        externalId: 'BATCH-LONG-TYPE',
        authors: 'A. Test',
        year: 2026,
        title: 'Bounded provider metadata',
        containerTitle: 'Test Journal',
        doi: '',
        pmid: '',
        officialUrl: 'https://europepmc.org/article/test',
        publicationType: 'Journal Article, Research Support, N.I.H., Extramural, Research Support, N.I.H., Intramural, Comparative Study, Review, Meta-Analysis',
        rights: 'Metadata only',
        license: '',
      }] : [],
    });
    await dataSource.query(
      `INSERT INTO scientific_import_items(import_id,requested_name,normalized_name,status,candidate_payload) VALUES
       ($1,'Batchus alpha','Batchus alpha','pending',$2),
       ($1,'Batchus beta','Batchus beta','pending',$3),
       ($1,'Batchus incertus',NULL,'ambiguous',$4)`,
      [
        importId,
        JSON.stringify(candidate('Batchus alpha', 900001)),
        JSON.stringify(candidate('Batchus beta', 900002)),
        JSON.stringify({ ...candidate('Batchus incertus', 900003), ambiguous: true }),
      ],
    );
    await request(app.getHttpServer())
      .get(`/api/v1/scientific-imports/items?importId=${importId}&status=reviewable&page=1&pageSize=5`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toHaveLength(3);
        expect(body.total).toBe(3);
        expect(body.counts).toMatchObject({ pending: 2, ambiguous: 1, accepted: 0 });
      });
    await request(app.getHttpServer())
      .patch('/api/v1/scientific-imports/items/batch-accept')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({ importId, note: 'Revue groupée des correspondances exactes de recette.' })
      .expect(200)
      .expect(({ body }) => expect(body).toEqual({ accepted: 2, remaining: 0 }));
    await request(app.getHttpServer())
      .get(`/api/v1/scientific-imports/items?importId=${importId}&status=accepted&page=1&pageSize=5`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toHaveLength(2);
        expect(body.counts).toMatchObject({ pending: 0, ambiguous: 1, accepted: 2 });
      });
    const species = await dataSource.query<Array<{ validation_status: string }>>(
      `SELECT validation_status FROM botanical_species WHERE scientific_name IN ('Batchus alpha','Batchus beta')`,
    );
    expect(species).toHaveLength(2);
    expect(species.every((row) => row.validation_status === 'draft')).toBe(true);
    const sources = await dataSource.query<Array<{ publication_type: string }>>(
      `SELECT publication_type FROM scientific_sources WHERE external_id='BATCH-LONG-TYPE'`,
    );
    expect(sources[0].publication_type).toHaveLength(120);
  });

  it('protects enrichment, previews safely and applies only a reviewed proposal', async () => {
    const [species] = await dataSource.query<Array<{ id: string; version: number }>>(
      `SELECT id,version FROM botanical_species WHERE scientific_name='Catalogus testensis'`,
    );
    expect(species).toBeDefined();
    await request(app.getHttpServer())
      .get('/api/v1/scientific-enrichments/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/scientific-enrichments/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ speciesIds: [species.id], providers: ['gbif'] })
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({ total: 1, requiresHumanReview: true });
        expect(body.unchangedResources).toEqual(expect.arrayContaining(['reference_images', 'observations']));
      });
    const jobId = randomUUID(), resultId = randomUUID();
    await dataSource.query(
      `INSERT INTO scientific_enrichment_jobs(id,fingerprint,requested_by,status,species_ids,providers,total_count,processed_count,completed_at)
       VALUES($1,$2,$3,'review_pending',$4,$5,1,1,now())`,
      [jobId, createHash('sha256').update(jobId).digest('hex'), adminId, [species.id], JSON.stringify(['gbif'])],
    );
    const current = { version: species.version, scientificName: 'Catalogus testensis', genus: 'Catalogus', family: 'Testaceae', taxonomicAuthor: 'A.Test', rank: 'species', status: 'accepted' };
    const taxonomy = { scientificName: 'Catalogus testensis', genus: 'Catalogus', family: 'Testaceae', taxonomicAuthor: 'A.Test', rank: 'species', status: 'accepted', externalId: '999999', sourceUrl: 'https://www.gbif.org/species/999999', ambiguous: false };
    await dataSource.query(
      `INSERT INTO scientific_enrichment_results(id,job_id,species_id,status,current_snapshot,proposed_changes,source_summary)
       VALUES($1,$2,$3,'review_pending',$4,$5,$6)`,
      [resultId, jobId, species.id, JSON.stringify(current), JSON.stringify({ taxonomy, externalIdentifiers: [], synonyms: [], literature: [], differences: [] }), JSON.stringify([{ provider: 'gbif', found: true }])],
    );
    const [{ imagesBefore }] = await dataSource.query<Array<{ imagesBefore: number }>>(`SELECT count(*)::int AS "imagesBefore" FROM reference_images WHERE species_id=$1`, [species.id]);
    await request(app.getHttpServer())
      .patch(`/api/v1/scientific-enrichments/results/${resultId}/review`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({ decision: 'accepted', note: 'Correspondance taxonomique vérifiée pour la recette.' })
      .expect(200)
      .expect(({ body }) => expect(body.status).toBe('accepted'));
    const [after] = await dataSource.query<Array<{ version: number; images: number; status: string }>>(
      `SELECT s.version,(SELECT count(*)::int FROM reference_images i WHERE i.species_id=s.id) images,
       (SELECT status FROM scientific_enrichment_results WHERE id=$2) status FROM botanical_species s WHERE s.id=$1`,
      [species.id, resultId],
    );
    expect(after).toMatchObject({ version: species.version + 1, images: imagesBefore, status: 'accepted' });
  });

  it('protects imports and publishes only a selective validated catalog package', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/scientific-imports/preview')
      .set('Authorization', `Bearer ${token}`)
      .send({ names: ['Prunus africana'], source: 'gbif', mergeStrategy: 'review', confirmLicenses: true })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/scientific-imports/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ names: ['Prunus africana', 'Prunus africana'], source: 'gbif', mergeStrategy: 'review', confirmLicenses: true })
      .expect(201)
      .expect(({ body }) => expect(body).toMatchObject({ total: 2, unique: 1, duplicates: 1 }));

    // Création et publication vivent dans la console (ADR-0032) : un non-administrateur n'y trouve aucune adresse.
    await request(app.getHttpServer())
      .post('/api/v1/tranquil/catalog-packages')
      .set('Authorization', `Bearer ${token}`)
      .send({ slug: 'centre-test', name: 'Centre test', scopeType: 'custom', filters: {} })
      .expect(404);
    const created = await request(app.getHttpServer())
      .post('/api/v1/tranquil/catalog-packages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ slug: 'centre-test', name: 'Centre test', scopeType: 'custom', filters: {} })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/tranquil/catalog-packages/${created.body.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.itemCount).toBeGreaterThan(0));
    await request(app.getHttpServer())
      .get(`/api/v1/catalog-packages/${created.body.id}/species?page=1&pageSize=1`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toHaveLength(1);
        expect(body.pageSize).toBe(1);
        expect(body.total).toBeGreaterThan(0);
      });
  });

  it('synchronizes ten offline observations idempotently, pulls changes, detects conflict and propagates a tombstone', async () => {
    const syncedSurveyId = randomUUID();
    const surveyOperation = {
      operationId: randomUUID(),
      entityType: 'survey',
      entityId: syncedSurveyId,
      action: 'upsert',
      baseRevision: 0,
      payload: {
        id: syncedSurveyId,
        code: 'ENQ-2026-SYNC0001',
        title: 'Lot hors ligne',
        investigatorName: 'Collector Test',
        region: 'Centre',
        department: '',
        subdivision: '',
        locality: 'Yaoundé',
        objective: '',
        generalNotes: '',
        status: 'draft',
        revision: 1,
        createdAt: now,
        updatedAt: now,
      },
    };
    const observationOperations = Array.from({ length: 10 }, (_, index) => {
      const id = randomUUID();
      return {
        operationId: randomUUID(),
        entityType: 'observation',
        entityId: id,
        action: 'upsert',
        baseRevision: 0,
        payload: {
          id,
          surveyId: syncedSurveyId,
          revision: 1,
          createdAt: now,
          updatedAt: now,
          localName: `Plante ${index + 1}`,
          localNameLanguage: '',
          presumedScientificName: '',
          botanicalFamily: '',
          otherLocalNames: [],
          identificationCertainty: 'unknown',
          identificationStatus: 'unknown',
          identificationNotes: '',
          lifeForm: 'unknown',
          generalDescription: '',
          leavesDescription: '',
          flowersDescription: '',
          fruitsDescription: '',
          barkOrStemDescription: '',
          rootsDescription: '',
          observedHabitat: '',
          plantCondition: '',
          additionalNotes: '',
          uses: [],
          sources: [],
          location: undefined,
        },
      };
    });
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [surveyOperation] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'accepted',
          serverRevision: 1,
        }),
      );
    const firstPush = await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: observationOperations })
      .expect(201);
    expect(firstPush.body.results).toHaveLength(10);
    expect(
      firstPush.body.results.every(
        (item: { status: string }) => item.status === 'accepted',
      ),
    ).toBe(true);
    const replay = await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: observationOperations })
      .expect(201);
    expect(replay.body).toEqual(firstPush.body);
    const count = await dataSource.query<Array<{ count: string }>>(
      'SELECT count(*)::text AS count FROM observations WHERE survey_id = $1',
      [syncedSurveyId],
    );
    expect(count[0].count).toBe('10');

    const pull = await request(app.getHttpServer())
      .get('/api/v1/sync/pull?cursor=0&limit=100')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(pull.body.changes).toHaveLength(11);
    expect(Number(pull.body.nextCursor)).toBeGreaterThan(0);
    await request(app.getHttpServer())
      .get('/api/v1/sync/pull?cursor=0&limit=100')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.changes).toHaveLength(0));

    const target = observationOperations[0];
    const firstUpdate = {
      ...target,
      operationId: randomUUID(),
      baseRevision: 1,
      payload: {
        ...target.payload,
        revision: 2,
        updatedAt: '2026-10-27T10:10:00.000Z',
        additionalNotes: 'Modification appareil A',
      },
    };
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [firstUpdate] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'accepted',
          serverRevision: 2,
        }),
      );
    const concurrent = {
      ...target,
      operationId: randomUUID(),
      baseRevision: 1,
      payload: {
        ...target.payload,
        revision: 2,
        updatedAt: '2026-10-27T10:11:00.000Z',
        additionalNotes: 'Modification appareil B',
      },
    };
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [concurrent] })
      .expect(201)
      .expect(({ body }) => {
        expect(body.results[0]).toMatchObject({
          status: 'conflict',
          code: 'revision_conflict',
          serverRevision: 2,
        });
        expect(body.results[0].serverSnapshot.additionalNotes).toBe(
          'Modification appareil A',
        );
      });

    const deletion = {
      operationId: randomUUID(),
      entityType: 'observation',
      entityId: target.entityId,
      action: 'delete',
      baseRevision: 2,
      payload: {},
    };
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [deletion] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'accepted',
          serverRevision: 3,
        }),
      );
    const afterDelete = await request(app.getHttpServer())
      .get(`/api/v1/sync/pull?cursor=${pull.body.nextCursor}&limit=100`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(
      afterDelete.body.changes.some(
        (item: { entityId: string; action: string }) =>
          item.entityId === target.entityId && item.action === 'delete',
      ),
    ).toBe(true);
  });

  it('revalidates a rejected Android-shaped operation without duplicating it', async () => {
    const operationId = randomUUID();
    const entityId = randomUUID();
    const sourceId = randomUUID();
    const payload = {
      id: entityId,
      surveyId,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      localName: 'Forme Android',
      localNameLanguage: '',
      presumedScientificName: '',
      botanicalFamily: '',
      otherLocalNames: [],
      identificationCertainty: 'unknown',
      identificationStatus: 'unknown',
      identificationNotes: '',
      lifeForm: 'unknown',
      generalDescription: '',
      leavesDescription: '',
      flowersDescription: '',
      fruitsDescription: '',
      barkOrStemDescription: '',
      rootsDescription: '',
      observedHabitat: '',
      plantCondition: '',
      additionalNotes: '',
      uses: [],
      sources: [
        {
          id: sourceId,
          type: 'direct-observation',
          respondentAlias: '',
          collectedAt: now,
          consent: 'not-applicable',
          provenanceNotes: '',
          observationId: entityId,
        },
      ],
    };
    const operation = {
      operationId,
      entityType: 'observation',
      entityId,
      action: 'upsert',
      baseRevision: 0,
      payload,
    };
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [operation] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'rejected',
          code: 'invalid_payload',
        }),
      );
    const wireSource = Object.fromEntries(
      Object.entries(payload.sources[0]).filter(
        ([key]) => key !== 'observationId',
      ),
    );
    const corrected = {
      ...operation,
      payload: { ...payload, sources: [wireSource] },
    };
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [corrected] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'accepted',
          serverRevision: 1,
        }),
      );
    await request(app.getHttpServer())
      .post('/api/v1/sync/push')
      .set('Authorization', `Bearer ${token}`)
      .send({ operations: [corrected] })
      .expect(201)
      .expect(({ body }) =>
        expect(body.results[0]).toMatchObject({
          status: 'accepted',
          serverRevision: 1,
        }),
      );
    expect(await dataSource.getRepository(UserEntity).count()).toBe(5);
    const [{ count }] = await dataSource.query(
      'SELECT COUNT(*)::int AS count FROM observations WHERE id = $1',
      [entityId],
    );
    expect(count).toBe(1);
  });

  it('uploads, verifies, replays and protects a private photo', async () => {
    const photoId = randomUUID();
    const content = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x45, 0x56, 0x2d, 0x50, 0x48, 0x4f, 0x54, 0x4f,
    ]);
    const metadata = {
      id: photoId,
      type: 'leaf',
      mimeType: 'image/jpeg',
      size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      createdAt: now,
      caption: 'Photo fictive',
    };
    const base = `/api/v1/observations/${observationId}/photos`;
    await request(app.getHttpServer())
      .post(base)
      .set('Authorization', `Bearer ${token}`)
      .send(metadata)
      .expect(201)
      .expect(({ body }) =>
        expect(body).toMatchObject({ id: photoId, transferStatus: 'pending' }),
      );
    await request(app.getHttpServer())
      .post(base)
      .set('Authorization', `Bearer ${token}`)
      .send(metadata)
      .expect(201);
    await request(app.getHttpServer())
      .put(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.alloc(content.length))
      .expect(400);
    await request(app.getHttpServer())
      .put(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg')
      .send(content)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          id: photoId,
          transferStatus: 'uploaded',
          sha256: metadata.sha256,
        }),
      );
    await request(app.getHttpServer())
      .put(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg')
      .send(content)
      .expect(200);
    const download = await request(app.getHttpServer())
      .get(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(download.body as Buffer).toEqual(content);
    expect(download.headers['etag']).toBe(`"sha256-${metadata.sha256}"`);
    await request(app.getHttpServer())
      .get(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);
    const [{ count }] = await dataSource.query(
      'SELECT COUNT(*)::int AS count FROM botanical_photos WHERE id = $1',
      [photoId],
    );
    expect(count).toBe(1);
    await request(app.getHttpServer())
      .delete(`${base}/${photoId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`${base}/${photoId}/content`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('synchronizes reported adverse manifestations, keeps them for legacy clients and rejects inconsistent references', async () => {
    const surveyIdJ5 = randomUUID();
    const observationIdJ5 = randomUUID();
    const useId = randomUUID();
    const push = (operations: unknown[]) =>
      request(app.getHttpServer())
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${token}`)
        .send({ operations })
        .expect(201);
    await push([{
      operationId: randomUUID(), entityType: 'survey', entityId: surveyIdJ5, action: 'upsert', baseRevision: 0,
      payload: { id: surveyIdJ5, code: 'ENQ-2026-J5000001', title: 'Phytovigilance', investigatorName: 'Collector Test', region: 'Ouest',
        department: '', subdivision: '', locality: 'Bangangté', objective: '', generalNotes: '', status: 'draft', revision: 1, createdAt: now, updatedAt: now },
    }]);
    const legacyUse = { id: useId, category: 'medicinal', reportedIndication: 'paludisme', plantPart: 'feuilles', reportedPreparation: 'décoction',
      reportedAdministration: 'boire', reportedFrequency: 'matin et soir', reportedPrecautions: '', notes: '' };
    const legacyPayload = {
      id: observationIdJ5, surveyId: surveyIdJ5, revision: 1, createdAt: now, updatedAt: now, localName: 'Kinkéliba', localNameLanguage: '',
      presumedScientificName: '', botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown',
      identificationNotes: '', lifeForm: 'unknown', generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '',
      barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '', uses: [legacyUse], sources: [],
    };
    const event = (overrides: Record<string, unknown> = {}) => ({
      id: randomUUID(), relatedUseId: useId, reportedTerm: 'mal au ventre', bodySystem: 'digestive', onsetPeriod: 'mars 2026',
      onsetDelay: '2 heures', duration: '1 jour', perceivedIntensity: 'forte', evolution: 'resolved', plantContinuation: 'stopped',
      rechallenge: 'not-retaken', severity: 'moderate', consequences: ['plant-stopped', 'medical-consultation'], consequenceNotes: '',
      concomitantStatus: 'reported', concomitantProducts: [{ id: randomUUID(), type: 'medication', name: 'paracétamol', notes: '' }],
      otherFactors: '', notes: '', ...overrides,
    });
    const firstEvent = event();
    const secondEvent = event({ relatedUseId: null, reportedTerm: 'ça donne des boutons', bodySystem: 'cutaneous', severity: 'unknown',
      consequences: ['none'], concomitantStatus: 'unknown', concomitantProducts: [] });
    const structured = {
      ...legacyPayload, plantOrigins: ['purchased'], adverseEvents: [firstEvent, secondEvent],
      uses: [{ ...legacyUse, plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'], plantQuantity: 'une poignée',
        preparedQuantity: '1 litre', administeredQuantity: 'un verre bien rempli', administeredAmount: 1.5, administeredUnit: 'bamboo-glass',
        useDuration: '5 jours', doseStatus: 'reported' }],
    };
    const created = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationIdJ5, action: 'upsert', baseRevision: 0, payload: structured }]);
    expect(created.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 1 });
    const snapshot = created.body.results[0].serverSnapshot;
    expect(snapshot.plantOrigins).toEqual(['purchased']);
    expect(snapshot.uses[0]).toMatchObject({ plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'], doseStatus: 'reported' });
    // ADR-0021 amendé : la dose du terrain traverse la synchronisation, chiffre et contenant, sans perdre les mots du répondant.
    expect(snapshot.uses[0]).toMatchObject({ administeredAmount: 1.5, administeredUnit: 'bamboo-glass', administeredQuantity: 'un verre bien rempli' });

    expect(snapshot.adverseEvents.map((item: { reportedTerm: string }) => item.reportedTerm)).toEqual(['mal au ventre', 'ça donne des boutons']);
    expect(snapshot.adverseEvents[0].concomitantProducts[0]).toMatchObject({ type: 'medication', name: 'paracétamol' });

    // Un client antérieur à J5 n'envoie pas les nouvelles clés : rien n'est effacé.
    const legacyUpdate = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationIdJ5, action: 'upsert', baseRevision: 1,
      payload: { ...legacyPayload, revision: 2, additionalNotes: 'modifié par un ancien client' } }]);
    expect(legacyUpdate.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 2 });
    expect(legacyUpdate.body.results[0].serverSnapshot.adverseEvents).toHaveLength(2);
    expect(legacyUpdate.body.results[0].serverSnapshot.plantOrigins).toEqual(['purchased']);
    expect(legacyUpdate.body.results[0].serverSnapshot.uses[0].plantParts).toEqual(['leaf']);
    const legacyWithoutUse = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationIdJ5, action: 'upsert', baseRevision: 2,
      payload: { ...legacyPayload, revision: 3, uses: [] } }]);
    expect(legacyWithoutUse.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 3 });
    expect(legacyWithoutUse.body.results[0].serverSnapshot.adverseEvents.map((item: { relatedUseId: string | null }) => item.relatedUseId)).toEqual([null, null]);

    const invalid = (overrides: Record<string, unknown>) => ({
      operationId: randomUUID(), entityType: 'observation', entityId: observationIdJ5, action: 'upsert', baseRevision: 3,
      payload: { ...structured, revision: 4, adverseEvents: [event(overrides)] },
    });
    const rejectedCodes = await push([
      invalid({ relatedUseId: randomUUID() }),
      invalid({ severity: 'toxic' }),
      invalid({ concomitantStatus: 'none' }),
      invalid({ reportedTerm: '' }),
    ]);
    expect(rejectedCodes.body.results.map((item: { status: string; code: string }) => `${item.status}:${item.code}`))
      .toEqual(['rejected:unknown_related_use', 'rejected:invalid_payload', 'rejected:concomitant_products_without_report', 'rejected:invalid_payload']);

    const cleared = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationIdJ5, action: 'upsert', baseRevision: 3,
      payload: { ...structured, revision: 4, adverseEvents: [] } }]);
    expect(cleared.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 4 });
    const remaining = await dataSource.query<Array<{ count: number }>>('SELECT count(*)::int AS count FROM adverse_events WHERE observation_id = $1', [observationIdJ5]);
    expect(remaining[0].count).toBe(0);

    const restPayload: Record<string, unknown> = { ...structured };
    delete restPayload['surveyId'];
    delete restPayload['revision'];
    const restUseId = randomUUID();
    await request(app.getHttpServer())
      .post(`/api/v1/surveys/${surveyIdJ5}/observations`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...restPayload, id: randomUUID(), uses: [{ ...structured.uses[0], id: restUseId }], adverseEvents: [event({ relatedUseId: restUseId })] })
      .expect(201)
      .expect(({ body }) => {
        expect(body.adverseEvents).toHaveLength(1);
        expect(body.adverseEvents[0]).toMatchObject({ reportedTerm: 'mal au ventre', relatedUseId: restUseId, severity: 'moderate' });
        expect(body.uses[0].preparationMethods).toEqual(['decoction']);
      });
  });

  it('synchronizes the field-sheet details, keeps them for J5 clients and enforces their consistency (J5.3)', async () => {
    const surveyId = randomUUID(); const observationId = randomUUID(); const useId = randomUUID(); const sourceId = randomUUID(); const eventId = randomUUID();
    const push = (operations: unknown[]) =>
      request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`).send({ operations }).expect(201);
    await push([{ operationId: randomUUID(), entityType: 'survey', entityId: surveyId, action: 'upsert', baseRevision: 0,
      payload: { id: surveyId, code: 'ENQ-2026-J5300001', title: 'Fiche terrain', investigatorName: 'Collector Test', region: 'Ouest', department: 'Ndé',
        subdivision: '', locality: 'Bazou', objective: '', generalNotes: '', status: 'draft', revision: 1, createdAt: now, updatedAt: now } }]);
    const j5Use = { id: useId, category: 'medicinal', reportedIndication: 'paludisme', plantPart: '', reportedPreparation: '', reportedAdministration: '',
      reportedFrequency: '', reportedPrecautions: '', notes: '', plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'],
      plantQuantity: '', preparedQuantity: '', administeredQuantity: '', useDuration: '', doseStatus: 'not-asked' };
    const j5Source = { id: sourceId, type: 'interview', respondentAlias: 'R-12', collectedAt: now, consent: 'obtained', provenanceNotes: '' };
    const j5Event = { id: eventId, relatedUseId: useId, reportedTerm: 'brûlures au ventre', bodySystem: 'digestive', onsetPeriod: '', onsetDelay: '',
      duration: '', perceivedIntensity: '', evolution: 'resolved', plantContinuation: 'stopped', rechallenge: 'unknown', severity: 'mild', consequences: [],
      consequenceNotes: '', concomitantStatus: 'none', concomitantProducts: [], otherFactors: '', notes: '' };
    const j5Payload = {
      id: observationId, surveyId, revision: 1, createdAt: now, updatedAt: now, localName: 'Ndolé', localNameLanguage: 'Medumba', presumedScientificName: '',
      botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
      generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '',
      observedHabitat: '', plantCondition: '', additionalNotes: '', plantOrigins: ['wild'], uses: [j5Use], sources: [j5Source], adverseEvents: [j5Event],
    };
    const fieldSheet = {
      ...j5Payload, formNumber: 'F-031', harvestPlaces: ['forest', 'market'], harvestVillage: 'Bazou centre', harvestSeason: 'rainy-season', harvestMonth: 9,
      uses: [{ ...j5Use, mixtureStatus: 'mixture', mixturePlants: 'citronnelle', mixtureSubstances: ['honey'], mixtureFrequency: 'often' }],
      sources: [{ ...j5Source, informantProfile: 'traditional-healer', informantSex: 'female', informantAgeYears: 47, informantAgeGroup: '45-49',
        pregnancyAdvice: 'yes', pregnancyAdvicePlants: 'écorce amère', childAdvice: 'dont-know', childAdvicePlants: '' }],
      adverseEvents: [{ ...j5Event, bodySystems: ['digestive', 'hepatic'], onsetCategory: 'early', doseAtEvent: '2 verres', doseComparison: 'higher',
        intakesBeforeEvent: 3, treatmentDurationDays: 4, patientAgeValue: 8, patientAgeUnit: 'months', patientAgeGroup: 'infant', pregnancy: 'no',
        pregnancyMonth: null, breastfeeding: 'unknown', evolution: 'recovered' }],
    };
    const created = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 0, payload: fieldSheet }]);
    expect(created.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 1 });
    const snapshot = created.body.results[0].serverSnapshot;
    expect(snapshot).toMatchObject({ formNumber: 'F-031', harvestPlaces: ['forest', 'market'], harvestSeason: 'rainy-season', harvestMonth: 9 });
    expect(snapshot.uses[0]).toMatchObject({ mixtureStatus: 'mixture', mixtureSubstances: ['honey'], mixtureFrequency: 'often' });
    expect(snapshot.sources[0]).toMatchObject({ informantProfile: 'traditional-healer', informantAgeYears: 47, informantAgeGroup: '45-49', pregnancyAdvicePlants: 'écorce amère' });
    expect(snapshot.adverseEvents[0]).toMatchObject({ bodySystem: 'digestive', bodySystems: ['digestive', 'hepatic'], onsetCategory: 'early', intakesBeforeEvent: 3,
      patientAgeValue: 8, patientAgeUnit: 'months', patientAgeGroup: 'infant', evolution: 'recovered' });

    // Un client J5 renvoie la fiche sans les champs J5.3 : ils sont conservés.
    const j5Update = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 1,
      payload: { ...j5Payload, revision: 2, additionalNotes: 'modifié par un client J5' } }]);
    expect(j5Update.body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 2 });
    const kept = j5Update.body.results[0].serverSnapshot;
    expect(kept).toMatchObject({ formNumber: 'F-031', harvestVillage: 'Bazou centre', additionalNotes: 'modifié par un client J5' });
    expect(kept.sources[0]).toMatchObject({ informantProfile: 'traditional-healer', informantAgeGroup: '45-49' });
    expect(kept.uses[0]).toMatchObject({ mixtureStatus: 'mixture', mixturePlants: 'citronnelle' });
    expect(kept.adverseEvents[0]).toMatchObject({ bodySystems: ['digestive', 'hepatic'], patientAgeGroup: 'infant', doseComparison: 'higher' });
    // Un client J5 qui change le système unique remplace la liste par ce seul système.
    const j5System = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 2,
      payload: { ...j5Payload, revision: 3, adverseEvents: [{ ...j5Event, bodySystem: 'cutaneous' }] } }]);
    expect(j5System.body.results[0].serverSnapshot.adverseEvents[0]).toMatchObject({ bodySystem: 'cutaneous', bodySystems: ['cutaneous'], patientAgeGroup: 'infant' });

    const invalid = (payload: Record<string, unknown>) => ({ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert',
      baseRevision: 3, payload: { ...fieldSheet, revision: 4, ...payload } });
    const event = fieldSheet.adverseEvents[0]; const source = fieldSheet.sources[0]; const use = fieldSheet.uses[0];
    const rejected = await push([
      invalid({ adverseEvents: [{ ...event, patientAgeGroup: 'child' }] }),
      invalid({ sources: [{ ...source, informantAgeGroup: '18-24' }] }),
      invalid({ adverseEvents: [{ ...event, pregnancy: 'unknown', pregnancyMonth: 5 }] }),
      invalid({ adverseEvents: [{ ...event, bodySystem: 'hepatic' }] }),
      invalid({ uses: [{ ...use, mixtureStatus: 'single' }] }),
      invalid({ sources: [{ ...source, pregnancyAdvice: 'no' }] }),
      invalid({ harvestMonth: 13 }),
      invalid({ adverseEvents: [{ ...event, evolution: 'toxic' }] }),
    ]);
    expect(rejected.body.results.map((item: { status: string; code: string }) => `${item.status}:${item.code}`)).toEqual([
      'rejected:inconsistent_age_group', 'rejected:inconsistent_age_group', 'rejected:pregnancy_month_without_pregnancy', 'rejected:inconsistent_body_system',
      'rejected:mixture_details_without_mixture', 'rejected:advice_plants_without_yes', 'rejected:invalid_payload', 'rejected:invalid_payload',
    ]);

    // Le numéro de fiche est unique dans l'enquête, sans tenir compte de la casse.
    const otherId = randomUUID();
    const duplicate = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: otherId, action: 'upsert', baseRevision: 0,
      payload: { ...j5Payload, id: otherId, formNumber: 'f-031', uses: [], sources: [], adverseEvents: [] } }]);
    expect(duplicate.body.results[0]).toMatchObject({ status: 'rejected', code: 'duplicate_form_number' });
    const stored = await dataSource.query<Array<{ body_systems: string[]; informant_age_group: string }>>(
      `SELECT a.body_systems, s.informant_age_group FROM adverse_events a JOIN information_sources s ON s.observation_id = a.observation_id WHERE a.observation_id = $1`, [observationId]);
    expect(stored[0]).toMatchObject({ body_systems: ['cutaneous'], informant_age_group: '45-49' });
  });

  it('serves the field-sheet localities to everyone and lets only an administrator change them', async () => {
    const server = app.getHttpServer();
    const names = (body: Array<{ name: string }>) => body.map((item) => item.name);
    // La base E2E est conservée entre deux passages : le nom ajouté doit être unique.
    const added = `Bamena ${randomUUID().slice(0, 8)}`;
    // ...et il doit aussi être EFFACÉ. Ce test lit l'état de la liste au début, donc ce qu'il laisse derrière lui ne
    // le gêne qu'au passage suivant : un lieu actif oublié le 13 décembre 2026 a fait échouer ce test le 22, en
    // s'intercalant devant « Bangangté ». Le ménage se fait ici plutôt qu'à la fin, pour rattraper aussi les
    // reliquats des passages d'avant. Le « Bamena » du découpage livré n'a pas de suffixe : il n'est pas touché.
    await dataSource.query(`DELETE FROM localities WHERE name ~ '^Bamena [0-9a-f]{8}'`);
    const initial = await request(server).get('/api/v1/localities').set('Authorization', `Bearer ${token}`).expect(200);
    // ADR-0021 amendé : la liste porte le découpage entier, rendu du plus large au plus fin.
    const kinds = (body: Array<{ kind: string }>) => body.map((item) => item.kind);
    expect(kinds(initial.body).slice(0, 10)).toEqual(Array<string>(10).fill('region'));
    const localities = (initial.body as Array<{ name: string; kind: string }>).filter((item) => item.kind === 'locality');
    expect(names(localities).slice(0, 4)).toEqual(['Bangangté', 'Bazou', 'Banekane', 'Banngoulap']);
    const ouest = (initial.body as Array<{ id: string; name: string; kind: string }>).find((item) => item.kind === 'region' && item.name === 'Ouest');
    const nde = (initial.body as Array<{ id: string; name: string; kind: string; parentId: string | null }>).find((item) => item.kind === 'department' && item.name === 'Ndé');
    expect(nde?.parentId).toBe(ouest?.id);
    expect((initial.body as Array<{ name: string; kind: string; parentId: string | null }>)
      .filter((item) => item.kind === 'subdivision' && item.parentId === nde?.id).map((item) => item.name))
      .toEqual(['Bangangté', 'Bazou', 'Tonga', 'Bassamba']);
    await request(server).get('/api/v1/localities').expect(401);
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${token}`).send({ name: added }).expect(403);
    await request(server).get('/api/v1/localities/all').set('Authorization', `Bearer ${reviewerToken}`).expect(403);
    const created = await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`).send({ name: `  ${added} `, position: 4 }).expect(201);
    expect(created.body).toMatchObject({ name: added, position: 4, active: true });
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`).send({ name: added.toUpperCase() }).expect(409);
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`).send({ name: '   ' }).expect(400);
    await request(server).patch(`/api/v1/localities/${created.body.id}`).set('Authorization', `Bearer ${adminToken}`).send({ active: false }).expect(200);
    const visible = await request(server).get('/api/v1/localities').set('Authorization', `Bearer ${token}`).expect(200);
    expect(names(visible.body)).not.toContain(added);
    const all = await request(server).get('/api/v1/localities/all').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(all.body.find((item: { name: string }) => item.name === added)).toMatchObject({ active: false });
    const audit = await dataSource.query<Array<{ count: number }>>(`SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'locality' AND entity_id = $1`, [created.body.id]);
    expect(audit[0].count).toBe(2);

    // Un lieu se range sous le niveau juste au-dessus : un arrondissement sous un département, jamais sous une région.
    const village = `Bamena ${randomUUID().slice(0, 8)}`;
    const bangangte = (initial.body as Array<{ id: string; name: string; kind: string }>).find((item) => item.kind === 'subdivision' && item.name === 'Bangangté');
    const attached = await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: village, kind: 'locality', parentId: bangangte?.id }).expect(201);
    expect(attached.body).toMatchObject({ kind: 'locality', parentId: bangangte?.id });
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${village} bis`, kind: 'subdivision', parentId: ouest?.id }).expect(400);
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `${village} ter`, kind: 'region', parentId: ouest?.id }).expect(400);
    // Le même nom existe à deux niveaux — Bangangté est un arrondissement et son chef-lieu — mais pas deux fois au même.
    await request(server).post('/api/v1/localities').set('Authorization', `Bearer ${adminToken}`)
      .send({ name: village, kind: 'locality', parentId: bangangte?.id }).expect(409);
  });

  it('computes descriptive statistics scoped by role and matching the stored data (J6)', async () => {
    const server = app.getHttpServer();
    const [{ owner_id: collectorId }] = await dataSource.query<Array<{ owner_id: string }>>(`SELECT owner_id FROM surveys WHERE code = 'ENQ-2026-J5300001'`);
    const countSql = (where: string, values: unknown[] = []) => dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM observations o JOIN surveys s ON s.id = o.survey_id WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL ${where}`, values).then((rows) => rows[0].count);

    await request(server).get('/api/v1/statistics').expect(401);
    const own = await request(server).get('/api/v1/statistics').set('Authorization', `Bearer ${token}`).expect(200);
    expect(own.body.scope).toBe('own');
    expect(own.body.totals.observations).toBe(await countSql('AND s.owner_id = $1', [collectorId]));
    const study = await request(server).get('/api/v1/statistics').set('Authorization', `Bearer ${reviewerToken}`).expect(200);
    expect(study.body.scope).toBe('study');
    expect(study.body.totals.observations).toBe(await countSql(''));
    expect(study.body.totals.observations).toBeGreaterThanOrEqual(own.body.totals.observations);

    const [{ count: storedEvents }] = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM adverse_events a JOIN observations o ON o.id = a.observation_id JOIN surveys s ON s.id = o.survey_id
       WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL AND s.owner_id = $1`, [collectorId]);
    expect(own.body.totals.manifestations).toBe(storedEvents);
    expect(own.body.totals.manifestations).toBeGreaterThan(0);
    const [{ count: hepatic }] = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM adverse_events a JOIN observations o ON o.id = a.observation_id JOIN surveys s ON s.id = o.survey_id
       WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL AND s.owner_id = $1 AND (CASE WHEN cardinality(a.body_systems) > 0 THEN 'hepatic' = ANY(a.body_systems) ELSE a.body_system = 'hepatic' END)`, [collectorId]);
    const filtered = await request(server).get('/api/v1/statistics').query({ bodySystem: 'hepatic' }).set('Authorization', `Bearer ${token}`).expect(200);
    expect(filtered.body.totals.manifestations).toBe(hepatic);
    expect(filtered.body.frequencies.bodySystems.find((item: { value: string }) => item.value === 'hepatic')?.count ?? 0).toBe(hepatic);
    expect(filtered.body.options.terms.length).toBe(own.body.options.terms.length);

    const plant = own.body.plants[0];
    const byPlant = await request(server).get('/api/v1/statistics').query({ plant: plant.key }).set('Authorization', `Bearer ${token}`).expect(200);
    expect(byPlant.body.totals).toMatchObject({ plants: 1, observations: plant.observations, manifestations: plant.manifestations });
    const term = own.body.frequencies.terms[0];
    const byTerm = await request(server).get('/api/v1/statistics').query({ term: term.value }).set('Authorization', `Bearer ${token}`).expect(200);
    expect(byTerm.body.totals.manifestations).toBe(term.count);

    await request(server).get('/api/v1/statistics').query({ bodySystem: 'toxic' }).set('Authorization', `Bearer ${token}`).expect(400);
    await request(server).get('/api/v1/statistics').query({ unknown: '1' }).set('Authorization', `Bearer ${token}`).expect(400);
  });

  it('keeps the normalized-term dictionary, the per-manifestation decision and the reviewer harmonization consistent (J6.1)', async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const dictionary = await request(server).get('/api/v1/normalized-terms').set(auth(token)).expect(200);
    const abdominal = dictionary.body.find((term: { label: string }) => term.label === 'Douleur abdominale');
    expect(abdominal).toMatchObject({ bodySystem: 'digestive', active: true, reviewed: false });
    expect(dictionary.body.length).toBeGreaterThanOrEqual(40);
    await request(server).post('/api/v1/normalized-terms').set(auth(token)).send({ label: 'Test', bodySystem: 'general' }).expect(403);
    const label = `Terme E2E ${randomUUID().slice(0, 8)}`;
    const created = await request(server).post('/api/v1/normalized-terms').set(auth(adminToken))
      .send({ label, bodySystem: 'digestive', synonyms: [' ventre qui crie ', 'ventre qui crie'] }).expect(201);
    expect(created.body).toMatchObject({ label, synonyms: ['ventre qui crie'], reviewed: false });
    await request(server).post('/api/v1/normalized-terms').set(auth(adminToken)).send({ label: label.toUpperCase(), bodySystem: 'digestive' }).expect(409);
    await request(server).post('/api/v1/normalized-terms').set(auth(adminToken)).send({ label: 'X', bodySystem: 'toxic' }).expect(400);

    // Décision de l'enquêteur synchronisée avec la manifestation.
    const surveyId = randomUUID(); const observationId = randomUUID(); const verbatim = `ventre qui crie ${randomUUID().slice(0, 6)}`;
    const push = (operations: unknown[]) => request(server).post('/api/v1/sync/push').set(auth(token)).send({ operations }).expect(201);
    await push([{ operationId: randomUUID(), entityType: 'survey', entityId: surveyId, action: 'upsert', baseRevision: 0,
      payload: { id: surveyId, code: `ENQ-2026-${randomUUID().slice(0, 8).toUpperCase()}`, title: 'Normalisation', investigatorName: 'Collector Test', region: '', department: '',
        subdivision: '', locality: 'Bazou', objective: '', generalNotes: '', status: 'draft', revision: 1, createdAt: now, updatedAt: now } }]);
    const event = (overrides: Record<string, unknown> = {}) => ({ id: randomUUID(), relatedUseId: null, reportedTerm: verbatim, bodySystem: 'unclassified', onsetPeriod: '', onsetDelay: '',
      duration: '', perceivedIntensity: '', evolution: 'unknown', plantContinuation: 'unknown', rechallenge: 'unknown', severity: 'unknown', consequences: [], consequenceNotes: '',
      concomitantStatus: 'unknown', concomitantProducts: [], otherFactors: '', notes: '', ...overrides });
    const payload = (events: unknown[], revision = 1) => ({ id: observationId, surveyId, revision, createdAt: now, updatedAt: now, localName: 'Plante E2E', localNameLanguage: '',
      presumedScientificName: '', botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
      generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '',
      additionalNotes: '', uses: [], sources: [], adverseEvents: events });
    const accepted = event({ proposedTerm: label, normalizedTerm: label, normalizedTermId: created.body.id, normalizationStatus: 'accepted', normalizationBy: 'collector' });
    const first = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 0, payload: payload([accepted]) }]);
    expect(first.body.results[0].status).toBe('accepted');
    expect(first.body.results[0].serverSnapshot.adverseEvents[0]).toMatchObject({ reportedTerm: verbatim, normalizedTerm: label, normalizationStatus: 'accepted', normalizationBy: 'collector' });
    const rejected = await push([
      { operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 1, payload: payload([{ ...accepted, normalizedTerm: '' }], 2) },
      { operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 1, payload: payload([{ ...accepted, normalizedTermId: randomUUID() }], 2) },
      { operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 1, payload: payload([{ ...accepted, normalizationStatus: 'pending' }], 2) },
    ]);
    expect(rejected.body.results.map((item: { code: string }) => item.code)).toEqual(['inconsistent_normalization', 'unknown_normalized_term', 'inconsistent_normalization']);
    // Un client antérieur (sans ces clés) conserve la décision.
    const legacy = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 1,
      payload: payload([{ ...event(), id: accepted.id }], 2) }]);
    expect(legacy.body.results[0].serverSnapshot.adverseEvents[0]).toMatchObject({ normalizedTerm: label, normalizationStatus: 'accepted' });

    // Harmonisation par un réviseur : refus, puis terme du dictionnaire; la correction part dans le journal de synchronisation.
    await request(server).get('/api/v1/normalization/terms').set(auth(token)).expect(403);
    const rows = await request(server).get('/api/v1/normalization/terms').set(auth(reviewerToken)).expect(200);
    const row = rows.body.find((item: { label: string }) => item.label === verbatim);
    expect(row).toMatchObject({ manifestations: 1, pending: 0, decisions: [{ normalizedTerm: label, count: 1 }] });
    const [{ sequence: before }] = await dataSource.query<Array<{ sequence: string }>>('SELECT coalesce(max(sequence), 0)::text AS sequence FROM sync_changes');
    await request(server).post('/api/v1/normalization/apply').set(auth(reviewerToken)).send({ termKey: row.termKey, normalizedTermId: abdominal.id }).expect(200)
      .expect(({ body }) => expect(body).toEqual({ observations: 1, manifestations: 1 }));
    await request(server).post('/api/v1/normalization/apply').set(auth(reviewerToken)).send({ termKey: row.termKey, normalizedTermId: randomUUID() }).expect(400);
    await request(server).post('/api/v1/normalization/apply').set(auth(reviewerToken)).send({ termKey: 'terme absent de l’étude', normalizedTermId: null }).expect(404);
    const [stored] = await dataSource.query<Array<{ reported_term: string; normalized_term: string; normalization_status: string; normalization_by: string }>>(
      'SELECT reported_term, normalized_term, normalization_status, normalization_by FROM adverse_events WHERE id = $1', [accepted.id]);
    expect(stored).toMatchObject({ reported_term: verbatim, normalized_term: 'Douleur abdominale', normalization_status: 'modified', normalization_by: 'reviewer' });
    const changes = await dataSource.query<Array<{ revision: number; snapshot: { adverseEvents: Array<{ normalizedTerm: string }> } }>>(
      'SELECT revision, snapshot FROM sync_changes WHERE entity_id = $1 AND sequence > $2::bigint ORDER BY sequence', [observationId, before]);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ revision: 3, snapshot: { adverseEvents: [{ normalizedTerm: 'Douleur abdominale' }] } });
    // L'enquêteur, hors ligne, avait modifié la même fiche à partir de la révision 2 : conflit durable, rien d'écrasé.
    const offlineEdit = await push([{ operationId: randomUUID(), entityType: 'observation', entityId: observationId, action: 'upsert', baseRevision: 2,
      payload: { ...payload([{ ...accepted, notes: 'modifié hors ligne' }], 3) } }]);
    expect(offlineEdit.body.results[0]).toMatchObject({ status: 'conflict', code: 'revision_conflict', serverRevision: 3 });
    expect(offlineEdit.body.results[0].serverSnapshot.adverseEvents[0]).toMatchObject({ normalizedTerm: 'Douleur abdominale', normalizationBy: 'reviewer' });
    const [kept] = await dataSource.query<Array<{ normalized_term: string; notes: string }>>('SELECT normalized_term, notes FROM adverse_events WHERE id = $1', [accepted.id]);
    expect(kept).toMatchObject({ normalized_term: 'Douleur abdominale', notes: '' });
    const stats = await request(server).get('/api/v1/statistics').set(auth(token)).expect(200);
    expect(stats.body.frequencies.normalizedTerms.find((item: { label: string }) => item.label === 'Douleur abdominale')?.count).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(stats.body.duplicates)).toBe(true);
  });

  it('compares field manifestations with validated literature and lists investigation leads (J6.2)', async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const suffix = randomUUID().slice(0, 8);
    const name = `Testplanta litteraria ${suffix}`;
    const [{ id: adminId }] = await dataSource.query<Array<{ id: string }>>(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    const [{ id: speciesId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status) VALUES ($1, 'Testplanta', 'Testaceae', $2, 'validated') RETURNING id`, [name, adminId]);
    const [{ id: sourceId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO scientific_sources (provider, external_id, authors, publication_year, title, container_title, doi, official_url, review_status)
       VALUES ('crossref', $1, '["A. Auteur", "B. Autrice"]'::jsonb, 2021, 'Effets indésirables rapportés', 'Revue de test', '10.0000/test', 'https://doi.org/10.0000/test', 'pending') RETURNING id`, [`test-${suffix}`]);
    await dataSource.query('INSERT INTO species_sources (species_id, source_id, relation_type) VALUES ($1, $2, $3)', [speciesId, sourceId, 'bibliography']);
    const terms = (await request(server).get('/api/v1/normalized-terms').set(auth(token)).expect(200)).body as Array<{ id: string; label: string }>;
    const termId = (label: string) => terms.find((term) => term.label === label)!.id;

    // Une affirmation exige une référence acceptée et un terme connu; elle n'entre dans la comparaison qu'une fois validée.
    const assertion = (normalizedTermId: string, statement: string) => ({ category: 'adverse_effect', evidenceNature: 'clinical', statement, sourceIds: [sourceId], normalizedTermId, relevantPage: 'p. 12' });
    await request(server).post(`/api/v1/species/${speciesId}/assertions`).set(auth(reviewerToken)).send(assertion(termId('Diarrhée'), 'Diarrhées décrites.')).expect(400);
    await request(server).patch(`/api/v1/species/sources/${sourceId}/review`).set(auth(reviewerToken)).send({ status: 'accepted', note: 'Référence vérifiée' }).expect(200);

    // J10 (ADR-0034, amendement du 12 décembre 2026) : le résumé autorisé est la seule chose que le modèle lira.
    // Il est saisi par un réviseur, qui déclare sous quels droits il le conserve ; un import ne l'écrase pas.
    const abstract = `Une décoction de feuilles de ${name} est rapportée dans trois villages de l'Ouest du Cameroun. `
      + 'Les auteurs décrivent des diarrhées et une atteinte hépatique chez quatre patients adultes, sans causalité établie.';
    await request(server).put(`/api/v1/species/sources/${sourceId}/abstract`).set(auth(token))
      .send({ abstract, rights: 'Résumé recopié par le collecteur' }).expect(403);
    await request(server).put(`/api/v1/species/sources/${sourceId}/abstract`).set(auth(reviewerToken))
      .send({ abstract: 'x'.repeat(20_001) }).expect(400);
    await request(server).put(`/api/v1/species/sources/${randomUUID()}/abstract`).set(auth(reviewerToken))
      .send({ abstract }).expect(404);
    const saved = await request(server).put(`/api/v1/species/sources/${sourceId}/abstract`).set(auth(reviewerToken))
      .send({ abstract, rights: 'Résumé recopié de la page de l’éditeur, usage de citation' }).expect(200);
    expect(saved.body).toMatchObject({ length: abstract.length });
    const [stored] = await dataSource.query<Array<{ authorized_abstract: string; rights: string }>>(
      'SELECT authorized_abstract, rights FROM scientific_sources WHERE id = $1', [sourceId]);
    expect(stored.authorized_abstract).toBe(abstract);
    expect(stored.rights).toContain('citation');
    expect(abstract.length).toBeGreaterThanOrEqual(200); // sans quoi l'extraction refuserait la source
    // Les droits déjà déclarés survivent à un enregistrement qui n'en nomme pas de nouveaux.
    await request(server).put(`/api/v1/species/sources/${sourceId}/abstract`).set(auth(reviewerToken))
      .send({ abstract }).expect(200);
    const [kept] = await dataSource.query<Array<{ rights: string }>>('SELECT rights FROM scientific_sources WHERE id = $1', [sourceId]);
    expect(kept.rights).toContain('citation');
    const [{ count: abstractAudit }] = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'catalog_review' AND entity_id = $1 AND action = 'source_abstract_set'`, [sourceId]);
    expect(abstractAudit).toBe(2);
    await request(server).post(`/api/v1/species/${speciesId}/assertions`).set(auth(reviewerToken)).send(assertion(randomUUID(), 'Terme inconnu.')).expect(400);
    await request(server).post(`/api/v1/species/${speciesId}/assertions`).set(auth(token)).send(assertion(termId('Diarrhée'), 'Collecteur.')).expect(403);
    const diarrhea = await request(server).post(`/api/v1/species/${speciesId}/assertions`).set(auth(reviewerToken)).send(assertion(termId('Diarrhée'), 'Diarrhées décrites après décoction.')).expect(201);
    const jaundice = await request(server).post(`/api/v1/species/${speciesId}/assertions`).set(auth(reviewerToken)).send(assertion(termId('Jaunisse'), 'Atteinte hépatique décrite.')).expect(201);
    for (const id of [diarrhea.body.id, jaundice.body.id]) await request(server).patch(`/api/v1/species/${speciesId}/assertions/${id}`).set(auth(reviewerToken)).send({ status: 'accepted', note: 'Vérifiée' }).expect(200);

    // Terrain : deux fiches au nom scientifique présumé de l'espèce, manifestations normalisées.
    const surveyId = randomUUID();
    const push = (operations: unknown[]) => request(server).post('/api/v1/sync/push').set(auth(token)).send({ operations }).expect(201);
    await push([{ operationId: randomUUID(), entityType: 'survey', entityId: surveyId, action: 'upsert', baseRevision: 0,
      payload: { id: surveyId, code: `ENQ-2026-${randomUUID().slice(0, 8).toUpperCase()}`, title: 'Littérature', investigatorName: 'Collector Test', region: '', department: '',
        subdivision: '', locality: 'Bazou', objective: '', generalNotes: '', status: 'draft', revision: 1, createdAt: now, updatedAt: now } }]);
    const event = (label: string, extra: Record<string, unknown> = {}) => ({ id: randomUUID(), relatedUseId: null, reportedTerm: `terme ${label}`, bodySystem: 'digestive', bodySystems: ['digestive'],
      onsetPeriod: '', onsetDelay: '', duration: '', perceivedIntensity: '', evolution: 'unknown', plantContinuation: 'unknown', rechallenge: 'unknown', severity: 'mild', consequences: [],
      consequenceNotes: '', concomitantStatus: 'unknown', concomitantProducts: [], otherFactors: '', notes: '', proposedTerm: label, normalizedTerm: label, normalizedTermId: termId(label),
      normalizationStatus: 'accepted', normalizationBy: 'collector', ...extra });
    const observation = (events: unknown[]) => { const id = randomUUID(); return { operationId: randomUUID(), entityType: 'observation', entityId: id, action: 'upsert', baseRevision: 0,
      payload: { id, surveyId, revision: 1, createdAt: now, updatedAt: now, localName: 'Plante test', localNameLanguage: '', presumedScientificName: name.toUpperCase(), botanicalFamily: '',
        otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown', generalDescription: '', leavesDescription: '',
        flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '', uses: [], sources: [], adverseEvents: events } }; };
    const pushed = await push([observation([event('Diarrhée'), event('Vomissements')]), observation([event('Diarrhée'), event('Vomissements', { severity: 'severe' })])]);
    expect(pushed.body.results.map((item: { status: string }) => item.status)).toEqual(['accepted', 'accepted']);

    await request(server).get('/api/v1/literature/species').set(auth(token)).expect(403);
    const overview = await request(server).get('/api/v1/literature/species').set(auth(reviewerToken)).expect(200);
    expect(overview.body.notice).toContain('ne démontre ni causalité ni toxicité');
    expect(overview.body.species.find((row: { speciesId: string }) => row.speciesId === speciesId)).toMatchObject({ presumedObservations: 2, confirmedObservations: 0, manifestations: 4, both: 1, fieldOnly: 1, literatureOnly: 1 });
    const comparison = await request(server).get(`/api/v1/literature/species/${speciesId}`).set(auth(reviewerToken)).expect(200);
    expect(comparison.body.both).toHaveLength(1);
    expect(comparison.body.both[0]).toMatchObject({ term: 'Diarrhée', fieldCount: 2, confirmedCount: 0, observations: 2 });
    expect(comparison.body.both[0].assertions[0].sources[0]).toMatchObject({ authors: 'A. Auteur, B. Autrice', year: 2021, doi: '10.0000/test', page: 'p. 12' });
    expect(comparison.body.fieldOnly.map((row: { term: string }) => row.term)).toEqual(['Vomissements']);
    expect(comparison.body.literatureOnly.map((row: { term: string }) => row.term)).toEqual(['Jaunisse']);
    await request(server).get(`/api/v1/literature/species/${randomUUID()}`).set(auth(reviewerToken)).expect(404);
    const signals = await request(server).get('/api/v1/literature/signals').set(auth(adminToken)).expect(200);
    const mine = signals.body.signals.filter((signal: { speciesId: string }) => signal.speciesId === speciesId);
    expect(mine.map((signal: { kind: string }) => signal.kind)).toEqual(['serious-outcome', 'frequent-system', 'undocumented-term']);
    expect(mine.find((signal: { kind: string }) => signal.kind === 'undocumented-term')).toMatchObject({ detail: 'Vomissements', count: 2 });
    expect(signals.body.signals.every((signal: { message: string }) => !/toxique/i.test(signal.message))).toBe(true);
  });

  it('queues phytochemical analyses under quotas, keeps evidence pending until review and serves accepted molecules offline (J7)', async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const suffix = randomUUID().slice(0, 8);
    const [{ id: adminId }] = await dataSource.query<Array<{ id: string }>>(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    const species = async (status: string, genus: string) => (await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status) VALUES ($1, $2, 'Testaceae', $3, $4) RETURNING id`,
      [`${genus} phytochimica ${suffix}`, genus, adminId, status]))[0].id;
    const validated = await species('validated', `Testchemia${suffix}`);
    const other = await species('validated', `Testaltera${suffix}`);
    const draft = await species('draft', `Testdraft${suffix}`);
    // Le schéma E2E est conservé d'une exécution à l'autre : les analyses restées en file (aucun worker ici) sont closes.
    await dataSource.query(`UPDATE insilico_analyses SET status = 'cancelled' WHERE status IN ('pending','running')`);

    // Les quotas se règlent dans la console (ADR-0032) : hors administrateur, l'adresse n'existe pas.
    await request(server).get('/api/v1/tranquil/insilico/settings').set(auth(token)).expect(404);
    await request(server).patch('/api/v1/tranquil/insilico/settings').set(auth(adminToken)).send({ maxActivePerUser: 0, maxDailyPerUser: 10 }).expect(400);
    await request(server).patch('/api/v1/tranquil/insilico/settings').set(auth(adminToken)).send({ maxActivePerUser: 1, maxDailyPerUser: 500 }).expect(200)
      .expect(({ body }) => expect(body).toEqual({ maxActivePerUser: 1, maxDailyPerUser: 500 }));

    // Tout utilisateur connecté peut lancer une analyse, sur une espèce validée et dans la limite de ses quotas.
    await request(server).post('/api/v1/insilico/analyses').send({ speciesId: validated }).expect(401);
    await request(server).post('/api/v1/insilico/analyses').set(auth(token)).send({ speciesId: draft }).expect(400);
    await request(server).post('/api/v1/insilico/analyses').set(auth(token)).send({ speciesId: validated, extra: true }).expect(400);
    const started = await request(server).post('/api/v1/insilico/analyses').set(auth(token)).send({ speciesId: validated }).expect(201);
    expect(started.body.status).toBe('pending');
    await request(server).post('/api/v1/insilico/analyses').set(auth(token)).send({ speciesId: other }).expect(429);
    await request(server).post('/api/v1/insilico/analyses').set(auth(reviewerToken)).send({ speciesId: validated }).expect(409);
    await request(server).patch(`/api/v1/insilico/analyses/${started.body.id}/cancel`).set(auth(reviewerToken)).expect(403);
    await request(server).patch(`/api/v1/insilico/analyses/${started.body.id}/cancel`).set(auth(token)).expect(200)
      .expect(({ body }) => expect(body.status).toBe('cancelled'));
    await request(server).patch(`/api/v1/insilico/analyses/${started.body.id}/cancel`).set(auth(token)).expect(409);

    // Saisie manuelle : CID et DOI validés à l'entrée, vérifiés ensuite par le worker.
    const manual = { speciesId: validated, pubchemCid: 5280343, referenceDoi: 'https://doi.org/10.1055/S-2007-969351', evidenceLevel: 'identified', plantPart: 'feuilles' };
    await request(server).post('/api/v1/insilico/manual-metabolites').set(auth(token)).send({ ...manual, referenceDoi: 'pas un doi' }).expect(400);
    await request(server).post('/api/v1/insilico/manual-metabolites').set(auth(token)).send({ ...manual, evidenceLevel: 'proved' }).expect(400);
    const queued = await request(server).post('/api/v1/insilico/manual-metabolites').set(auth(token)).send(manual).expect(201);
    const [stored] = await dataSource.query<Array<{ parameters: Record<string, unknown> }>>('SELECT parameters FROM insilico_analyses WHERE id = $1', [queued.body.id]);
    expect(stored.parameters).toMatchObject({ pubchemCid: 5280343, referenceDoi: '10.1055/s-2007-969351', evidenceLevel: 'identified' });

    // Résultat tel que l'écrit le worker : deux preuves rapportées pour une molécule, en attente de validation.
    await dataSource.query(`UPDATE insilico_analyses SET status = 'awaiting_validation', finished_at = now() WHERE id = $1`, [queued.body.id]);
    const inchikey = `${inchikeyLetters(suffix)}-UHFFFAOYSA-N`;
    const [{ id: metaboliteId }] = await dataSource.query<Array<{ id: string }>>(`INSERT INTO metabolites (inchikey, preferred_name, molecular_formula, exact_mass, canonical_smiles,
      structure_source, rdkit_version, np_pathway) VALUES ($1, 'Molécule test', 'C15H10O7', 302.042653, 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12', 'pubchem', '2026.09.2', 'Shikimates and Phenylpropanoids')
      RETURNING id`, [inchikey]);
    const evidence = await dataSource.query<Array<{ id: string }>>(`INSERT INTO species_metabolite_evidence (species_id, metabolite_id, evidence_level, source, reference_doi, analysis_id, created_by)
      VALUES ($1, $2, 'reported', 'manual', '10.0000/a', $3, $4), ($1, $2, 'identified', 'manual', '10.0000/b', $3, $4) RETURNING id`, [validated, metaboliteId, queued.body.id, adminId]);

    const collectorView = await request(server).get(`/api/v1/insilico/species/${validated}`).set(auth(token)).expect(200);
    expect(collectorView.body).toMatchObject({ canLaunch: true, canReview: false, accepted: [], pending: [], counts: { pending: { evidence: 2, metabolites: 1 } } });
    expect(collectorView.body.analyses.map((row: { id: string }) => row.id)).toContain(started.body.id);
    await request(server).get(`/api/v1/insilico/species/${draft}`).set(auth(token)).expect(404);
    const reviewerView = await request(server).get(`/api/v1/insilico/species/${validated}`).set(auth(reviewerToken)).expect(200);
    expect(reviewerView.body.pending).toHaveLength(1);
    expect(reviewerView.body.pending[0]).toMatchObject({ inchikey, highestLevel: 'identified', evidence: [{ reviewStatus: 'pending' }, { reviewStatus: 'pending' }] });

    const ids = evidence.map((row) => row.id);
    await request(server).patch('/api/v1/insilico/evidence/review').set(auth(token)).send({ ids, decision: 'accepted' }).expect(403);
    await request(server).patch('/api/v1/insilico/evidence/review').set(auth(reviewerToken)).send({ ids: [], decision: 'accepted' }).expect(400);
    await request(server).patch('/api/v1/insilico/evidence/review').set(auth(reviewerToken)).send({ ids, decision: 'accepted', note: 'Références vérifiées' }).expect(200)
      .expect(({ body }) => expect(body).toEqual({ updated: 2, completedAnalyses: 1 }));
    const [analysis] = await dataSource.query<Array<{ status: string; validated_at: string | null }>>('SELECT status, validated_at FROM insilico_analyses WHERE id = $1', [queued.body.id]);
    expect(analysis.status).toBe('completed');
    expect(analysis.validated_at).not.toBeNull();

    // Seules les relations acceptées sont dans la fiche (mise en cache) et dans le paquet catalogue hors ligne.
    const detail = await request(server).get(`/api/v1/species/${validated}`).set(auth(token)).expect(200);
    expect(detail.body.phytochemistry.attribution).toContain('CC BY 4.0');
    expect(detail.body.phytochemistry.metabolites).toHaveLength(1);
    expect(detail.body.phytochemistry.metabolites[0]).toMatchObject({ smiles: 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12', evidence: [{ doi: '10.0000/a' }, { doi: '10.0000/b' }] });
    // Classement documentaire (ADR-0033) : deux DOI distincts font deux articles, rien n'est en attente, et aucun
    // article n'est rattaché à un nom d'espèce douteux.
    expect(detail.body.phytochemistry.metabolites[0]).toMatchObject({ articleCount: 2, uncertainArticleCount: 0, pendingEvidenceCount: 0 });
    expect(detail.body.phytochemistry.metabolites[0].evidence[0]).toMatchObject({ referenceCheckResult: null, referenceCheckedAt: null });

    // La vérification des liens est un acte de revue : un collecteur ne peut pas la demander.
    await request(server).post('/api/v1/insilico/reference-checks').set(auth(token)).send({ speciesId: validated }).expect(403);
    await request(server).post('/api/v1/insilico/reference-checks').set(auth(reviewerToken)).send({ speciesId: validated, extra: true }).expect(400);
    const checkJob = await request(server).post('/api/v1/insilico/reference-checks').set(auth(reviewerToken)).send({ speciesId: validated }).expect(201);
    const [checkRow] = await dataSource.query<Array<{ kind: string; status: string }>>('SELECT kind, status FROM insilico_analyses WHERE id = $1', [checkJob.body.id]);
    expect(checkRow).toMatchObject({ kind: 'reference_check', status: 'pending' });
    await dataSource.query(`UPDATE insilico_analyses SET status = 'cancelled' WHERE id = $1`, [checkJob.body.id]);

    // J10 (ADR-0034) : l'aide documentaire est réservée à la revue, et elle reste indisponible tant qu'aucune clé
    // n'est configurée — ce qui est le cas en recette, de sorte qu'aucun appel distant ne peut partir d'un test.
    await request(server).post('/api/v1/ai/extractions').set(auth(token))
      .send({ speciesId: validated, sourceId: validated }).expect(403);
    await request(server).get(`/api/v1/ai/extractions/species/${validated}`).set(auth(token)).expect(403);
    await request(server).post('/api/v1/ai/extractions').set(auth(reviewerToken))
      .send({ speciesId: validated }).expect(400);
    await request(server).post('/api/v1/ai/extractions').set(auth(reviewerToken))
      .send({ speciesId: validated, sourceId: validated }).expect(503);
    const aiOverview = await request(server).get(`/api/v1/ai/extractions/species/${validated}`)
      .set(auth(reviewerToken)).expect(200);
    expect(aiOverview.body).toMatchObject({ provider: 'anthropic', model: 'claude-opus-5-5', available: false, runs: [], pending: [] });

    const created = await request(server).post('/api/v1/tranquil/catalog-packages').set(auth(adminToken))
      .send({ slug: `phyto-${suffix}`, name: 'Phytochimie test', scopeType: 'family', filters: { genus: `Testchemia${suffix}` } }).expect(201);
    await request(server).patch(`/api/v1/tranquil/catalog-packages/${created.body.id}/publish`).set(auth(adminToken)).expect(200);
    const offline = await request(server).get(`/api/v1/catalog-packages/${created.body.id}/phytochemistry`).set(auth(token)).expect(200);
    expect(offline.body).toMatchObject({ total: 1, pages: 1, items: [{ speciesId: validated, metabolites: [{ inchikey }] }] });
    const [{ count }] = await dataSource.query<Array<{ count: number }>>(`SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'species_metabolite_evidence' AND entity_id = ANY($1::uuid[])`, [ids]);
    expect(count).toBe(2);
  }, 30_000);

  it('submits accepted molecules for toxicity prediction, imports a results file and keeps every value the tool gave (J8)', async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const suffix = randomUUID().slice(0, 8);
    const [{ id: adminId }] = await dataSource.query<Array<{ id: string }>>(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    const species = async (status: string, genus: string) => (await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status) VALUES ($1, $2, 'Testaceae', $3, $4) RETURNING id`,
      [`${genus} toxica ${suffix}`, genus, adminId, status]))[0].id;
    const validated = await species('validated', `Testtoxa${suffix}`);
    const draft = await species('draft', `Testtoxd${suffix}`);
    const empty = await species('validated', `Testtoxe${suffix}`);
    const smiles = 'C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O)O)O';
    const inchikey = `${inchikeyLetters(suffix)}-UHFFFAOYSA-N`;
    const [{ id: metaboliteId }] = await dataSource.query<Array<{ id: string }>>(`INSERT INTO metabolites (inchikey, preferred_name, molecular_formula,
      canonical_smiles, structure_source, rdkit_version) VALUES ($1, 'Molécule test J8', 'C15H10O7', $2, 'pubchem', '2026.09.2') RETURNING id`, [inchikey, smiles]);
    await dataSource.query(`INSERT INTO species_metabolite_evidence (species_id, metabolite_id, evidence_level, source, reference_doi, review_status, created_by)
      VALUES ($1, $2, 'identified', 'manual', '10.0000/j8', 'accepted', $3)`, [validated, metaboliteId, adminId]);

    // Un lot ne part que d'une espèce validée dont la phytochimie a été revue.
    await request(server).post('/api/v1/insilico/toxicity/submissions').send({ speciesId: validated, tool: 'protox3', toolVersion: '3.0' }).expect(401);
    await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token)).send({ speciesId: draft, tool: 'protox3', toolVersion: '3.0' }).expect(400);
    await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token)).send({ speciesId: empty, tool: 'protox3', toolVersion: '3.0' }).expect(400);
    await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token)).send({ speciesId: validated, tool: 'inconnu', toolVersion: '3.0' }).expect(400);
    const submission = await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token))
      .send({ speciesId: validated, tool: 'protox3', toolVersion: '3.0', predictedOn: '2026-11-25', note: 'Recette J8' }).expect(201);
    expect(submission.body).toMatchObject({ status: 'awaiting_results', moleculeCount: 1 });
    await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token)).send({ speciesId: validated, tool: 'protox3', toolVersion: '3.0' }).expect(409);

    // Le fichier à soumettre à l'outil contient les structures figées du lot.
    const molecules = await request(server).get(`/api/v1/insilico/toxicity/submissions/${submission.body.id}/molecules`).set(auth(token)).expect(200);
    expect(molecules.headers['content-type']).toContain('text/csv');
    expect(molecules.text).toContain(`${smiles},${inchikey}`);

    // Dépôt du fichier de résultats : empreinte vérifiée, propriétaire seul autorisé.
    const results = `input,type,Target,Prediction,Probability\r\n${smiles},acute toxicity,LD50,1234 mg/kg,67\r\n${smiles},toxicity model,Hepatotoxicity,0,\r\n`;
    const sha256 = createHash('sha256').update(Buffer.from(results)).digest('hex');
    const upload = (value: string, body: string, query = `fileName=protox.csv&sha256=${sha256}`) => request(server)
      .put(`/api/v1/insilico/toxicity/submissions/${submission.body.id}/results?${query}`).set(auth(value)).set('Content-Type', 'text/csv').send(body);
    await upload(reviewerToken, results).expect(403);
    await upload(token, results, `fileName=protox.exe&sha256=${sha256}`).expect(400);
    await upload(token, `${results}x`).expect(400);
    const uploaded = await upload(token, results).expect(200);
    expect(uploaded.body).toMatchObject({ status: 'importing', sha256, bytes: Buffer.byteLength(results) });
    const [stored] = await dataSource.query<Array<{ kind: string; parameters: Record<string, unknown> }>>(
      'SELECT kind, parameters FROM insilico_analyses WHERE id = $1', [uploaded.body.analysisId]);
    expect(stored.kind).toBe('toxicity_import');
    expect(stored.parameters).toMatchObject({ submissionId: submission.body.id, fileName: 'protox.csv' });

    // Dépôt PAR MOLÉCULE (amendement de l'ADR-0027 du 22 décembre 2026). L'export de l'interface web de ProTox ne
    // nomme pas sa molécule : elle est désignée dans l'adresse, et le fichier n'a donc pas de colonne `input`.
    const webExport = '"Classification","Target","Shorthand","Prediction","Probability"\r\n"Organ toxicity","Hepatotoxicity","dili","Active","0.69"\r\n';
    const webSha = createHash('sha256').update(Buffer.from(webExport)).digest('hex');
    const uploadForMolecule = (value: string, moleculeId: string) => request(server)
      .put(`/api/v1/insilico/toxicity/submissions/${submission.body.id}/molecules/${moleculeId}/results?fileName=protox-web.csv&sha256=${webSha}`)
      .set(auth(value)).set('Content-Type', 'text/csv').send(webExport);
    await uploadForMolecule(reviewerToken, metaboliteId).expect(403);
    // Une molécule qui n'est pas dans ce lot n'accepte aucun fichier : le rattachement ne se devine pas.
    await uploadForMolecule(token, '00000000-0000-4000-8000-000000000000').expect(404);
    const perMolecule = await uploadForMolecule(token, metaboliteId).expect(200);
    expect(perMolecule.body).toMatchObject({ status: 'importing', metaboliteId, sha256: webSha });
    const [moleculeJob] = await dataSource.query<Array<{ parameters: Record<string, unknown> }>>(
      'SELECT parameters FROM insilico_analyses WHERE id = $1', [perMolecule.body.analysisId]);
    expect(moleculeJob.parameters).toMatchObject({ submissionId: submission.body.id, metaboliteId, fileName: 'protox-web.csv' });
    // Le fichier est rangé sous sa molécule, et la ligne du lot porte désormais son empreinte et sa date de dépôt.
    const [moleculeRow] = await dataSource.query<Array<{ source_sha256: string; object_key: string; deposited_at: string | null }>>(
      'SELECT source_sha256, object_key, deposited_at FROM toxicity_submission_molecules WHERE submission_id = $1 AND metabolite_id = $2',
      [submission.body.id, metaboliteId]);
    expect(moleculeRow.source_sha256).toBe(webSha);
    expect(moleculeRow.object_key).toContain(`${submission.body.id}/${metaboliteId}/`);
    expect(moleculeRow.deposited_at).not.toBeNull();
    const files = await request(server).get(`/api/v1/insilico/toxicity/submissions/${submission.body.id}/molecule-files`).set(auth(token)).expect(200);
    expect(files.body.molecules).toHaveLength(1);
    expect(files.body.molecules[0]).toMatchObject({ id: metaboliteId, sourceFileName: 'protox-web.csv', importedAt: null });

    // Résultat tel que l'écrit le serveur de calcul : une valeur mesurable et un point sans confiance.
    await dataSource.query(`UPDATE toxicity_submissions SET status = 'awaiting_validation', imported_at = now() WHERE id = $1`, [submission.body.id]);
    const predictions = await dataSource.query<Array<{ id: string }>>(`INSERT INTO toxicity_predictions (submission_id, metabolite_id, category,
      endpoint_key, endpoint_label, outcome, numeric_value, unit, probability, raw_row, model_name, model_version) VALUES
      ($1, $2, 'acute', 'ld50', 'LD50', 'value', 1234, 'mg/kg', 0.67, '{}'::jsonb, 'ProTox 3.0', '3.0'),
      ($1, $2, 'organ', 'hepatotoxicity', 'Hepatotoxicity', 'inactive', NULL, NULL, NULL, '{}'::jsonb, 'ProTox 3.0', '3.0') RETURNING id`,
      [submission.body.id, metaboliteId]);

    const collectorView = await request(server).get(`/api/v1/insilico/toxicity/species/${validated}`).set(auth(token)).expect(200);
    expect(collectorView.body.notice).toContain('ne mesurent rien');
    expect(collectorView.body).toMatchObject({ canReview: false, canSubmit: true, pending: [], counts: { pending: 2, accepted: 0 } });
    await request(server).get(`/api/v1/insilico/toxicity/species/${draft}`).set(auth(token)).expect(404);
    const reviewerView = await request(server).get(`/api/v1/insilico/toxicity/species/${validated}`).set(auth(reviewerToken)).expect(200);
    expect(reviewerView.body.pending).toHaveLength(1);
    expect(reviewerView.body.pending[0].predictions).toHaveLength(2);
    const acute = reviewerView.body.pending[0].predictions.find((row: { endpointKey: string }) => row.endpointKey === 'ld50');
    expect(acute).toMatchObject({ numericValue: 1234, unit: 'mg/kg', probability: 0.67, modelName: 'ProTox 3.0' });
    const organ = reviewerView.body.pending[0].predictions.find((row: { endpointKey: string }) => row.endpointKey === 'hepatotoxicity');
    expect(organ).toMatchObject({ outcome: 'inactive', numericValue: null, probability: null, unit: null });

    const ids = predictions.map((row) => row.id);
    await request(server).patch('/api/v1/insilico/toxicity/predictions/review').set(auth(token)).send({ ids, decision: 'accepted' }).expect(403);
    await request(server).patch('/api/v1/insilico/toxicity/predictions/review').set(auth(reviewerToken)).send({ ids: [], decision: 'accepted' }).expect(400);
    await request(server).patch('/api/v1/insilico/toxicity/predictions/review').set(auth(reviewerToken))
      .send({ ids, decision: 'accepted', note: 'Modèle et version vérifiés' }).expect(200)
      .expect(({ body }) => expect(body).toEqual({ updated: 2, completedSubmissions: 1 }));
    const [{ status }] = await dataSource.query<Array<{ status: string }>>('SELECT status FROM toxicity_submissions WHERE id = $1', [submission.body.id]);
    expect(status).toBe('completed');
    const accepted = await request(server).get(`/api/v1/insilico/toxicity/species/${validated}`).set(auth(token)).expect(200);
    expect(accepted.body.accepted[0].predictions.map((row: { endpointKey: string }) => row.endpointKey)).toEqual(['ld50', 'hepatotoxicity']);
    const [{ count }] = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'toxicity_prediction' AND entity_id = ANY($1::uuid[])`, [ids]);
    expect(count).toBe(2);
    // Le lot terminé ne reprend pas de fichier, et un nouveau lot redevient possible.
    await upload(token, results).expect(409);
    await request(server).post('/api/v1/insilico/toxicity/submissions').set(auth(token)).send({ speciesId: validated, tool: 'protox3', toolVersion: '3.0' }).expect(201);
  }, 30_000);

  it('restricts role changes to administrators and invalidates stale-role tokens', async () => {
    // Le changement de rôle est passé dans la console (ADR-0032) : un réviseur reçoit la réponse d'une adresse inconnue.
    await request(app.getHttpServer())
      .patch(`/api/v1/tranquil/users/${otherUserId}/role`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({ role: 'reviewer' })
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/api/v1/tranquil/users/${otherUserId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'reviewer' })
      .expect(200)
      .expect(({ body }) => expect(body.role).toBe('reviewer'));
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(401);
  });

  it('serves the administration console to administrators only and answers everyone else like an unknown address (ADR-0032)', async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const sections = ['overview', 'reviews', 'users', 'compute', 'sync', 'audit'];

    // Un refus doit être indiscernable d'une adresse qui n'existe pas : mêmes champs, même message, même statut.
    const unknown = await request(server).get('/api/v1/tranquil-inexistant').expect(404);
    const shape = (body: Record<string, unknown>) => ({ ...body, timestamp: null, path: null });
    for (const section of sections) {
      for (const headers of [undefined, auth(token), auth(reviewerToken), auth('jeton.invalide.ici')]) {
        const refused = headers
          ? await request(server).get(`/api/v1/tranquil/${section}`).set(headers).expect(404)
          : await request(server).get(`/api/v1/tranquil/${section}`).expect(404);
        expect(shape(refused.body)).toEqual(shape(unknown.body));
      }
    }

    // Les six sections répondent à l'administrateur, et leurs requêtes SQL s'exécutent sur la vraie base.
    const read = async (section: string) => (await request(server).get(`/api/v1/tranquil/${section}`).set(auth(adminToken)).expect(200)).body;
    const overview = await read('overview');
    expect(overview.accounts.admins).toBeGreaterThanOrEqual(1);
    expect(overview.collection.surveys).toBeGreaterThan(0);
    expect(typeof overview.reviews.total).toBe('number');
    expect(overview.sync).toEqual({ conflicts: expect.any(Number), rejected: expect.any(Number) });
    expect((await read('reviews')).queues).toHaveLength(9);
    const sync = await read('sync');
    expect(sync.conflicts.length).toBeGreaterThan(0);
    expect(sync.rejected.length).toBeGreaterThan(0);
    const compute = await read('compute');
    expect(Array.isArray(compute.analyses) && Array.isArray(compute.submissions)).toBe(true);

    // Aucun contenu de terrain ne sort de la console : ni instantané de conflit, ni fiche, ni position. Les noms de
    // champs sont relevés récursivement ; une valeur peut contenir un code comme `invalid_payload`, un champ non.
    const fieldNames = (value: unknown, found = new Set<string>()): Set<string> => {
      if (Array.isArray(value)) value.forEach((item) => fieldNames(item, found));
      else if (value && typeof value === 'object') {
        for (const [key, nested] of Object.entries(value)) { found.add(key); fieldNames(nested, found); }
      }
      return found;
    };
    const names = fieldNames([overview, sync, compute, await read('audit'), await read('users')]);
    for (const forbidden of ['snapshot', 'localSnapshot', 'serverSnapshot', 'payload', 'response', 'latitude', 'longitude', 'vernacularName', 'localName', 'notes', 'photos']) {
      expect([...names], `la console ne doit pas renvoyer ${forbidden}`).not.toContain(forbidden);
    }

    // Le journal est paginé et filtrable ; la liste des comptes se cherche par identité.
    const audit = (await request(server).get('/api/v1/tranquil/audit?page=1&pageSize=5&entityType=user').set(auth(adminToken)).expect(200)).body;
    expect(audit.items.length).toBeLessThanOrEqual(5);
    expect(audit.items.every((row: { entityType: string }) => row.entityType === 'user')).toBe(true);
    expect(audit.entityTypes).toContain('user');
    const accounts = (await request(server).get('/api/v1/tranquil/users?query=admin@example.test').set(auth(adminToken)).expect(200)).body;
    expect(accounts.items).toHaveLength(1);
    expect(accounts.items[0]).toMatchObject({ email: 'admin@example.test', role: 'admin', active: true });

    // Garde-fous : l'administrateur ne peut agir ni sur son propre rôle, ni sur sa propre activité.
    await request(server).patch(`/api/v1/tranquil/users/${adminId}/role`).set(auth(adminToken)).send({ role: 'collector' }).expect(409);
    await request(server).patch(`/api/v1/tranquil/users/${adminId}/activation`).set(auth(adminToken)).send({ active: false }).expect(409);
    await request(server).patch(`/api/v1/tranquil/users/${randomUUID()}/role`).set(auth(adminToken)).send({ role: 'collector' }).expect(404);
    await request(server).patch(`/api/v1/tranquil/users/${otherUserId}/role`).set(auth(adminToken)).send({ role: 'collector', extra: true }).expect(400);

    // Désactivation d'un compte : auditée une seule fois, même si la décision est rejouée.
    const before = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'user' AND entity_id = $1`, [otherUserId]);
    await request(server).patch(`/api/v1/tranquil/users/${otherUserId}/activation`).set(auth(adminToken)).send({ active: false })
      .expect(200).expect(({ body }) => expect(body).toMatchObject({ active: false, changed: true }));
    await request(server).patch(`/api/v1/tranquil/users/${otherUserId}/activation`).set(auth(adminToken)).send({ active: false })
      .expect(200).expect(({ body }) => expect(body.changed).toBe(false));
    const after = await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE entity_type = 'user' AND entity_id = $1`, [otherUserId]);
    expect(after[0].count).toBe(before[0].count + 1);
    await request(server).patch(`/api/v1/tranquil/users/${otherUserId}/activation`).set(auth(adminToken)).send({ active: true }).expect(200);

    // Les quotas d'analyses restent réglables depuis la console.
    await request(server).get('/api/v1/tranquil/insilico/settings').set(auth(adminToken)).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ maxActivePerUser: expect.any(Number), maxDailyPerUser: expect.any(Number) }));
  }, 30_000);

  it("borne par utilisateur les demandes d'aide documentaire et laisse l'administrateur régler la borne (J10, point 9 de l'ADR-0034)", async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const settings = '/api/v1/tranquil/ai/settings';
    const suffix = randomUUID().slice(0, 8);
    const [{ id: speciesId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status)
       VALUES ($1, $2, 'Testaceae', $3, 'validated') RETURNING id`,
      [`Quotaria documentaria ${suffix}`, `Quotaria${suffix}`, adminId]);
    // Source extractible : acceptée, avec un résumé autorisé assez long, et fictive de bout en bout.
    const abstract = 'Résumé fictif de recette, écrit ici pour que la source soit extractible sans rien emprunter à un article réel. '.repeat(3);
    const [{ id: sourceId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO scientific_sources (provider, external_id, title, official_url, authorized_abstract, review_status)
       VALUES ('crossref', $1, 'Article fictif de recette', 'https://example.test/quota', $2, 'accepted') RETURNING id`,
      [`quota-${suffix}`, abstract]);

    // La borne se règle dans la console (ADR-0032) : hors administrateur, l'adresse n'existe pas, en lecture comme
    // en écriture.
    await request(server).get(settings).set(auth(reviewerToken)).expect(404);
    await request(server).patch(settings).set(auth(reviewerToken)).send({ maxActivePerUser: 1, maxDailyPerUser: 20 }).expect(404);
    await request(server).get(settings).set(auth(adminToken)).expect(200)
      .expect(({ body }) => expect(body).toEqual({ maxActivePerUser: expect.any(Number), maxDailyPerUser: expect.any(Number) }));

    // Entrées bornées aux plages de l'ADR, et rien d'autre n'entre.
    for (const invalid of [{ maxActivePerUser: 0, maxDailyPerUser: 20 }, { maxActivePerUser: 1, maxDailyPerUser: 9999 },
      { maxActivePerUser: 21, maxDailyPerUser: 20 }, { maxActivePerUser: 1, maxDailyPerUser: 20, extra: true }])
      await request(server).patch(settings).set(auth(adminToken)).send(invalid).expect(400);

    // Enregistré, relu, et sans effet sur les quotas d'analyses de J7, qui partagent la table mais pas les colonnes.
    const insilicoBefore = (await request(server).get('/api/v1/tranquil/insilico/settings').set(auth(adminToken)).expect(200)).body;
    const quotaAudits = async () => (await dataSource.query<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM audit_events WHERE action = 'ai_quota_updated' AND entity_type = 'insilico_settings'
         AND entity_id = '00000000-0000-0000-0000-000000000001' AND actor_id = $1`, [adminId]))[0].count;
    const auditsBefore = await quotaAudits();
    await request(server).patch(settings).set(auth(adminToken)).send({ maxActivePerUser: 2, maxDailyPerUser: 7 }).expect(200)
      .expect(({ body }) => expect(body).toEqual({ maxActivePerUser: 2, maxDailyPerUser: 7 }));
    await request(server).get(settings).set(auth(adminToken)).expect(200)
      .expect(({ body }) => expect(body).toEqual({ maxActivePerUser: 2, maxDailyPerUser: 7 }));
    await request(server).get('/api/v1/tranquil/insilico/settings').set(auth(adminToken)).expect(200)
      .expect(({ body }) => expect(body).toEqual(insilicoBefore));
    expect(await quotaAudits()).toBe(auditsBefore + 1);

    // Les deux aperçus disent à l'écran où en est la personne connectée, avec les quatre nombres.
    const overviewQuota = async (kind: 'extractions' | 'syntheses') => (await request(server)
      .get(`/api/v1/ai/${kind}/species/${speciesId}`).set(auth(reviewerToken)).expect(200)).body.quota;
    for (const kind of ['extractions', 'syntheses'] as const)
      expect(await overviewQuota(kind)).toEqual({ maxActivePerUser: 2, maxDailyPerUser: 7, active: 0, daily: expect.any(Number) });

    // Ordre réel, mesuré ici et non supposé : la route vérifie d'abord qu'un fournisseur est configuré. Aucune clé
    // n'étant posée en recette — les deux lignes qui les vident dans `beforeAll` doivent rester —, la demande
    // s'arrête en 503 avant d'être comptée, quelle que soit la borne.
    await request(server).patch(settings).set(auth(adminToken)).send({ maxActivePerUser: 1, maxDailyPerUser: 20 }).expect(200);
    const [{ id: queuedSynthesis }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO ai_syntheses (species_id, status, provider, model, input_sha256, requested_by)
       VALUES ($1, 'pending', 'anthropic', 'claude-opus-5-5', $2, $3) RETURNING id`,
      [speciesId, 'a'.repeat(64), reviewerId]);
    await request(server).post('/api/v1/ai/extractions').set(auth(reviewerToken)).send({ speciesId, sourceId }).expect(503);
    expect(await overviewQuota('extractions')).toMatchObject({ maxActivePerUser: 1, active: 1 });

    // Pour atteindre le contrôle de quota, et lui seul, une clé fictive est posée le temps de la mesure. Le refus
    // est rendu avant l'écriture et avant toute instanciation de fournisseur : aucun appel distant ne peut partir.
    // La synthèse posée en file ci-dessus garantit en outre que la borne simultanée est franchie avant l'appel.
    const assertions = Array.from({ length: 3 }, (_, index) =>
      `Affirmation fictive ${index + 1} de recette, acceptée pour que la synthèse ait de quoi s'écrire.`);
    await dataSource.query(
      `INSERT INTO documentary_assertions (species_id, category, evidence_nature, statement, verification_status, created_by)
       SELECT $1, 'traditional_use', 'traditional_report', statement, 'accepted', $2 FROM unnest($3::text[]) AS statement`,
      [speciesId, adminId, assertions]);
    process.env['ANTHROPIC_API_KEY'] = 'cle-fictive-de-recette-aucun-appel';
    try {
      const refusedActive = await request(server).post('/api/v1/ai/extractions').set(auth(reviewerToken))
        .send({ speciesId, sourceId }).expect(429);
      expect(refusedActive.body.message).toBe("Limite de 1 demande(s) d'aide documentaire simultanée(s) atteinte.");
      // Même borne, même refus pour la synthèse : les deux compteurs sont additionnés (point 9).
      const refusedSynthesis = await request(server).post('/api/v1/ai/syntheses').set(auth(reviewerToken))
        .send({ speciesId }).expect(429);
      expect(refusedSynthesis.body.message).toBe("Limite de 1 demande(s) d'aide documentaire simultanée(s) atteinte.");
      // La borne par 24 heures refuse de son côté, et son message cite sa propre valeur.
      await request(server).patch(settings).set(auth(adminToken)).send({ maxActivePerUser: 20, maxDailyPerUser: 1 }).expect(200);
      const refusedDaily = await request(server).post('/api/v1/ai/extractions').set(auth(reviewerToken))
        .send({ speciesId, sourceId }).expect(429);
      expect(refusedDaily.body.message).toBe("Limite de 1 demande(s) d'aide documentaire par 24 heures atteinte.");
    } finally {
      process.env['ANTHROPIC_API_KEY'] = '';
    }
    // La recette retrouve son état : aucune clé, donc aucune aide documentaire disponible.
    await request(server).get(`/api/v1/ai/extractions/species/${speciesId}`).set(auth(reviewerToken)).expect(200)
      .expect(({ body }) => expect(body.available).toBe(false));
    // Un refus de quota n'écrit rien : ni exécution, ni audit de demande.
    const [{ count: written }] = await dataSource.query<Array<{ count: number }>>(
      'SELECT count(*)::int AS count FROM ai_extractions WHERE species_id = $1', [speciesId]);
    expect(written).toBe(0);
    await dataSource.query('DELETE FROM ai_syntheses WHERE id = $1', [queuedSynthesis]);
  }, 30_000);

  /**
   * J11 (ADR-0035) : l'identification assistée par photo. Ce test parcourt toute l'échelle des refus — fournisseur
   * absent, rôle, propriétaire, accord du répondant, vue non botanique, transfert inachevé, quota — et **s'arrête
   * là**. Aucun cas ne mène à une analyse acceptée : une analyse acceptée partirait vers un fournisseur distant, et
   * une recette ne doit jamais pouvoir dépenser d'argent. Ce que fait le serveur après l'acceptation est vérifié
   * par `src/ai/ai-photo-write.spec.ts`, contre un fournisseur factice.
   */
  it("n'envoie une photographie qu'avec l'accord du répondant, et sous quota (J11, ADR-0035)", async () => {
    const server = app.getHttpServer();
    const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
    const route = '/api/v1/ai/photo-identifications';
    const photoSurveyId = randomUUID();
    const consented = randomUUID();
    const refused = randomUUID();
    const push = (operations: unknown[]) =>
      request(server).post('/api/v1/sync/push').set(auth(token)).send({ operations }).expect(201);

    await push([{ operationId: randomUUID(), entityType: 'survey', entityId: photoSurveyId, action: 'upsert', baseRevision: 0,
      payload: { id: photoSurveyId, code: 'ENQ-2026-J1100001', title: 'Photos J11', investigatorName: 'Collector Test',
        region: 'Centre', department: 'Mfoundi', subdivision: '', locality: 'Yaoundé', objective: '', generalNotes: '',
        status: 'draft', revision: 1, createdAt: now, updatedAt: now } }]);
    const observation = (id: string, consent?: boolean) => ({
      id, surveyId: photoSurveyId, revision: 1, createdAt: now, updatedAt: now, localName: 'Plante J11',
      localNameLanguage: '', presumedScientificName: '', botanicalFamily: '', otherLocalNames: [],
      identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
      generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '',
      barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '',
      uses: [], sources: [], ...(consent === undefined ? {} : { aiPhotoConsent: consent }),
    });
    // L'accord voyage par la synchronisation, comme le reste de la fiche : c'est le client de terrain qui le pose.
    const pushed = await push([
      { operationId: randomUUID(), entityType: 'observation', entityId: consented, action: 'upsert', baseRevision: 0,
        payload: observation(consented, true) },
      // Celle-ci n'en parle pas du tout : un client qui ignore le champ ne peut pas ouvrir la fonction en silence.
      { operationId: randomUUID(), entityType: 'observation', entityId: refused, action: 'upsert', baseRevision: 0,
        payload: observation(refused) },
    ]);
    expect(pushed.body.results[0].serverSnapshot.aiPhotoConsent).toBe(true);
    expect(pushed.body.results[1].serverSnapshot.aiPhotoConsent).toBe(false);

    // Trois photographies, réellement déposées : une feuille sur chaque observation, et une vue « autre ».
    const content = Buffer.from('EV-J11-PHOTO');
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), content]);
    const upload = async (observationIdentifier: string, type: string) => {
      const photoId = randomUUID();
      const base = `/api/v1/observations/${observationIdentifier}/photos`;
      await request(server).post(base).set(auth(token)).send({
        id: photoId, type, mimeType: 'image/jpeg', size: jpeg.length,
        sha256: createHash('sha256').update(jpeg).digest('hex'), createdAt: now, caption: '',
      }).expect(201);
      await request(server).put(`${base}/${photoId}/content`).set(auth(token))
        .set('Content-Type', 'image/jpeg').send(jpeg).expect(200);
      return photoId;
    };
    const leaf = await upload(consented, 'leaf');
    const other = await upload(consented, 'other');
    const leafWithoutConsent = await upload(refused, 'leaf');
    // Déclarée mais jamais transférée : rien à envoyer, et le serveur doit le dire plutôt que de lire un fichier absent.
    const pending = randomUUID();
    await request(server).post(`/api/v1/observations/${consented}/photos`).set(auth(token)).send({
      id: pending, type: 'leaf', mimeType: 'image/jpeg', size: jpeg.length,
      sha256: createHash('sha256').update(jpeg).digest('hex'), createdAt: now, caption: '',
    }).expect(201);

    // Sans clé — l'état permanent de la recette —, la fonction se déclare indisponible avant tout le reste.
    await request(server).post(route).set(auth(token)).send({ observationId: consented, photoId: leaf }).expect(503);
    await request(server).get(`${route}/observations/${consented}`).set(auth(token)).expect(200)
      .expect(({ body }) => {
        expect(body.available).toBe(false);
        expect(body.runs).toEqual([]);
        // L'avertissement du point 9 accompagne la configuration : l'écran ne peut pas l'afficher sans lui.
        expect(body.warning).toContain('n’est pas entraîné sur la flore camerounaise');
        expect(body.quota).toMatchObject({ maxActivePerUser: expect.any(Number), active: 0 });
      });

    // Le réviseur lit, mais ne lance rien : ce n'est pas lui qui a recueilli l'accord du répondant.
    await request(server).post(route).set(auth(reviewerToken)).send({ observationId: consented, photoId: leaf }).expect(403);
    // Et sans accord, l'observation n'est même pas lisible par cette route : la fonction n'existe pas.
    await request(server).get(`${route}/observations/${refused}`).set(auth(token)).expect(403);

    // Une clé fictive est posée le temps de mesurer les refus qui viennent après. Aucun des cas ci-dessous
    // n'accepte une demande, donc aucun appel distant ne peut partir : `drain()` n'est jamais planifié.
    process.env['ANTHROPIC_API_KEY'] = 'cle-fictive-de-recette-aucun-appel';
    try {
      // Point 14 : l'accord manque, la photographie ne part pas.
      const withoutConsent = await request(server).post(route).set(auth(token))
        .send({ observationId: refused, photoId: leafWithoutConsent }).expect(403);
      expect(withoutConsent.body.message).toContain('accepté');
      // Point 1 : une vue « autre » peut montrer n'importe quoi, y compris des personnes.
      await request(server).post(route).set(auth(token)).send({ observationId: consented, photoId: other })
        .expect(400).expect(({ body }) => expect(body.message).toBe('photo_not_botanical_view'));
      await request(server).post(route).set(auth(token)).send({ observationId: consented, photoId: pending })
        .expect(400).expect(({ body }) => expect(body.message).toBe('photo_not_uploaded'));
      // L'isolement entre collecteurs n'est pas remesuré ici : la route applique la règle déjà vérifiée sur les
      // photographies elles-mêmes, et le second compte de recette a été désactivé puis réactivé par le test de la
      // console — son jeton ne vaut plus rien à ce stade de la suite.
      await request(server).post(route).set(auth(token)).send({ observationId: consented, photoId: randomUUID() }).expect(404);
      await request(server).post(route).set(auth(token)).send({ observationId: consented }).expect(400);

      // Point 13 : la borne par personne. Une analyse est posée en file à la main, puis la demande est refusée
      // avant toute écriture — c'est ce que vérifie le compte final.
      const [{ id: queued }] = await dataSource.query<Array<{ id: string }>>(
        `INSERT INTO photo_identifications (photo_id, observation_id, provider, model, requested_by)
         VALUES ($1, $2, 'anthropic', 'claude-opus-5-5', $3) RETURNING id`, [other, consented, userId]);
      const refusedActive = await request(server).post(route).set(auth(token))
        .send({ observationId: consented, photoId: leaf }).expect(429);
      expect(refusedActive.body.message).toBe('Limite de 1 analyse(s) de photo simultanée(s) atteinte.');
      // La borne se règle dans la console, et nulle part ailleurs.
      const settings = '/api/v1/tranquil/ai/photo-settings';
      const documentaryBefore = (await request(server).get('/api/v1/tranquil/ai/settings').set(auth(adminToken))
        .expect(200)).body;
      await request(server).get(settings).set(auth(token)).expect(404);
      for (const invalid of [{ maxActivePerUser: 0, maxDailyPerUser: 10 }, { maxActivePerUser: 11, maxDailyPerUser: 10 },
        { maxActivePerUser: 1, maxDailyPerUser: 101 }, { maxActivePerUser: 1, maxDailyPerUser: 10, extra: true }])
        await request(server).patch(settings).set(auth(adminToken)).send(invalid).expect(400);
      await request(server).patch(settings).set(auth(adminToken)).send({ maxActivePerUser: 4, maxDailyPerUser: 1 })
        .expect(200).expect(({ body }) => expect(body).toEqual({ maxActivePerUser: 4, maxDailyPerUser: 1 }));
      const refusedDaily = await request(server).post(route).set(auth(token))
        .send({ observationId: consented, photoId: leaf }).expect(429);
      expect(refusedDaily.body.message).toBe('Limite de 1 analyse(s) de photo par 24 heures atteinte.');
      // Les quotas d'aide documentaire partagent la table, pas les colonnes : ils n'ont pas bougé.
      await request(server).get('/api/v1/tranquil/ai/settings').set(auth(adminToken)).expect(200)
        .expect(({ body }) => expect(body).toEqual(documentaryBefore));
      await dataSource.query('DELETE FROM photo_identifications WHERE id = $1', [queued]);
    } finally {
      process.env['ANTHROPIC_API_KEY'] = '';
    }

    // Aucun refus n'a écrit la moindre analyse, et la recette retrouve son état : aucune clé, fonction absente.
    const [{ count }] = await dataSource.query<Array<{ count: number }>>(
      'SELECT count(*)::int AS count FROM photo_identifications WHERE observation_id = $1', [consented]);
    expect(count).toBe(0);
    await request(server).get(`${route}/observations/${consented}`).set(auth(token)).expect(200)
      .expect(({ body }) => expect(body.available).toBe(false));
  }, 30_000);
});

/**
 * Quatorze lettres tirées de l'empreinte d'un suffixe, pour un InChIKey de recette qui n'en heurte aucun autre.
 *
 * L'ancienne forme remplaçait chaque chiffre du suffixe par un « Q » : un suffixe entièrement numérique donnait
 * « QQQQQQQQQQQQQQ », et comme la table `metabolites` n'est pas vidée entre deux passages, deux recettes finissaient
 * par se heurter sur `metabolites_inchikey_key`. Vu le 13 décembre 2026, après une dizaine de passages.
 */
function inchikeyLetters(suffix: string): string {
  const letters = 'GHIJKLMNOP';
  return createHash('sha256').update(suffix).digest('hex')
    .replace(/[0-9]/g, (digit) => letters[Number(digit)]).slice(0, 14).toUpperCase();
}
