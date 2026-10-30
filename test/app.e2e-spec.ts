import { createHash, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/app.setup.js';
import { UserEntity } from '../src/database/entities.js';
import { databaseOptions } from '../src/database/database.options.js';
import { hashPassword } from '../src/users/password.js';

const E2E_SCHEMA = 'ethnovigil_e2e';

async function prepareIsolatedDatabase(): Promise<string> {
  try { process.loadEnvFile(); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const baseUrl = process.env['E2E_DATABASE_URL'] ?? process.env['DATABASE_URL'];
  if (!baseUrl) throw new Error('DATABASE_URL or E2E_DATABASE_URL is required for E2E tests');
  const base = new URL(baseUrl);
  const bootstrap = new DataSource(databaseOptions(base.toString(), false));
  await bootstrap.initialize();
  try {
    await bootstrap.query(`CREATE SCHEMA IF NOT EXISTS ${E2E_SCHEMA} AUTHORIZATION CURRENT_USER`);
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
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const surveyId = randomUUID();
  const observationId = randomUUID();
  const now = '2026-10-27T10:00:00.000Z';

  beforeAll(async () => {
    const isolatedDatabaseUrl = await prepareIsolatedDatabase();
    Object.assign(process.env, {
      NODE_ENV: 'test', DATABASE_URL: isolatedDatabaseUrl,
      DATABASE_SSL: 'false', JWT_SECRET: 'e2e-jwt-secret-that-is-at-least-32-characters', JWT_EXPIRES_IN_SECONDS: '900',
      CORS_ORIGINS: 'http://localhost:8100',
      MEDIA_STORAGE_PATH: '../.local/e2e-media',
    });
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    configureApplication(app, {
      host: '127.0.0.1', port: 3000, nodeEnv: 'test', corsOrigins: ['http://localhost:8100'],
      databaseUrl: process.env['DATABASE_URL']!, databaseSsl: false, jwtSecret: process.env['JWT_SECRET']!, jwtExpiresInSeconds: 900,
      mediaStoragePath: process.env['MEDIA_STORAGE_PATH']!,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    dataSource = app.get(DataSource);
    const [{ current_schema: currentSchema }] = await dataSource.query('SELECT current_schema()');
    if (currentSchema !== E2E_SCHEMA) {
      throw new Error(`Refusing destructive E2E setup outside the ${E2E_SCHEMA} schema`);
    }
    await dataSource.query('TRUNCATE sync_conflicts, sync_changes, sync_operations, audit_events, botanical_photos, observation_locations, information_sources, ethnobotanical_uses, observations, surveys, user_profiles, users CASCADE');
    await dataSource.getRepository(UserEntity).insert({
      id: userId, email: 'collector@example.test', displayName: 'Collector Test', role: 'collector', active: true,
      passwordHash: await hashPassword('correct horse battery staple'),
    });
    await dataSource.getRepository(UserEntity).insert({
      id: otherUserId, email: 'other@example.test', displayName: 'Other Collector', role: 'collector', active: true,
      passwordHash: await hashPassword('another correct horse battery'),
    });
  }, 30_000);

  afterAll(async () => { if (app) await app.close(); });

  it('keeps health public and sanitizes unknown-route errors', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200).expect(({ body }) => expect(body.status).toBe('ok'));
    const response = await request(app.getHttpServer()).get('/api/unknown?respondent=private').expect(404);
    expect(response.body.path).toBe('/api/unknown');
    expect(JSON.stringify(response.body)).not.toContain('private');
  });

  it('requires authentication and rejects invalid credentials', async () => {
    await request(app.getHttpServer()).get('/api/v1/surveys').expect(401);
    await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ identifier: 'collector@example.test', password: 'wrong password' }).expect(401);
    const response = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ identifier: 'collector@example.test', password: 'correct horse battery staple' }).expect(200);
    token = response.body.accessToken as string;
    expect(token).toBeTruthy();
    expect(response.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    const otherResponse = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ identifier: 'other@example.test', password: 'another correct horse battery' }).expect(200);
    otherToken = otherResponse.body.accessToken as string;
  });

  it('registers a phone collector, prevents duplication and updates only their profile', async () => {
    const registration = { givenName: 'Aline', familyName: 'Recette', phoneE164: '+237690123456', password: 'Terrain-Securise-2026!', termsAccepted: true };
    const created = await request(app.getHttpServer()).post('/api/v1/auth/register').send(registration).expect(201);
    const registrationToken = created.body.accessToken as string;
    expect(registrationToken).toBeTruthy();
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(registration).expect(409)
      .expect(({ body }) => expect(body.message).toBe('Registration unavailable'));
    await request(app.getHttpServer()).get('/api/v1/auth/me').set('Authorization', `Bearer ${registrationToken}`).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ phoneE164: '+237690123456', displayName: 'Aline Recette', role: 'collector' }));
    const profile = {
      givenName: 'Aline', familyName: 'Recette', academicTitle: '', institution: 'Institut de test', department: '', professionalEmail: '',
      primaryRegion: 'Centre', secondaryRegions: ['Littoral'], officialLanguages: ['Français'], localLanguages: ['Ewondo'],
      expertiseDomains: ['Ethnobotanique'], emergencyContact: '',
    };
    await request(app.getHttpServer()).patch('/api/v1/users/me/profile').set('Authorization', `Bearer ${registrationToken}`).send(profile).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ institution: 'Institut de test', professionalStatus: 'unverified', role: 'collector' }));
    const avatar = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x45, 0x56, 0x2d, 0x41, 0x56, 0x41, 0x54, 0x41, 0x52]);
    await request(app.getHttpServer()).put('/api/v1/users/me/profile/photo').set('Authorization', `Bearer ${registrationToken}`)
      .set('Content-Type', 'image/png').send(avatar).expect(204);
    const downloadedAvatar = await request(app.getHttpServer()).get('/api/v1/users/me/profile/photo').set('Authorization', `Bearer ${registrationToken}`).expect(200);
    expect(downloadedAvatar.body as Buffer).toEqual(avatar);
    await request(app.getHttpServer()).post('/api/v1/users/me/password').set('Authorization', `Bearer ${registrationToken}`)
      .send({ currentPassword: registration.password, newPassword: 'Nouveau-Terrain-2026!' }).expect(204);
    await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ identifier: registration.phoneE164, password: 'Nouveau-Terrain-2026!' }).expect(200);
    const [{ count }] = await dataSource.query('SELECT COUNT(*)::int AS count FROM audit_events WHERE actor_id = (SELECT id FROM users WHERE phone_e164 = $1)', [registration.phoneE164]);
    expect(count).toBe(4);
  });

  it('validates, creates, reads and revision-checks a survey', async () => {
    const survey = {
      id: surveyId, code: 'ENQ-2026-AB12CD34', title: 'Inventaire test', investigatorName: 'Collector Test',
      region: 'Centre', department: '', subdivision: '', locality: 'Yaoundé', objective: '', generalNotes: '',
      status: 'draft', revision: 1, createdAt: now, updatedAt: now,
    };
    await request(app.getHttpServer()).post('/api/v1/surveys').set('Authorization', `Bearer ${token}`)
      .send({ ...survey, unexpected: 'rejected' }).expect(400);
    await request(app.getHttpServer()).post('/api/v1/surveys').set('Authorization', `Bearer ${token}`)
      .send(survey).expect(201).expect(({ body }) => expect(body).toMatchObject({ id: surveyId, ownerId: userId, revision: 1 }));
    await request(app.getHttpServer()).get('/api/v1/surveys').set('Authorization', `Bearer ${token}`)
      .expect(200).expect(({ body }) => expect(body).toHaveLength(1));
    await request(app.getHttpServer()).patch(`/api/v1/surveys/${surveyId}`).set('Authorization', `Bearer ${token}`)
      .send({ expectedRevision: 1, updatedAt: '2026-10-27T10:01:00.000Z', title: 'Inventaire révisé' })
      .expect(200).expect(({ body }) => expect(body).toMatchObject({ title: 'Inventaire révisé', revision: 2 }));
    await request(app.getHttpServer()).patch(`/api/v1/surveys/${surveyId}`).set('Authorization', `Bearer ${token}`)
      .send({ expectedRevision: 1, updatedAt: '2026-10-27T10:02:00.000Z', title: 'Écrasement' }).expect(409);
  });

  it('isolates a collector from another collector survey', async () => {
    await request(app.getHttpServer()).get('/api/v1/surveys').set('Authorization', `Bearer ${otherToken}`)
      .expect(200).expect(({ body }) => expect(body).toHaveLength(0));
    await request(app.getHttpServer()).get(`/api/v1/surveys/${surveyId}`).set('Authorization', `Bearer ${otherToken}`).expect(403);
  });

  it('creates and reloads a relational observation with use, source and GPS', async () => {
    const payload = {
      id: observationId, createdAt: now, updatedAt: now, localName: 'Neem', localNameLanguage: '',
      presumedScientificName: 'Azadirachta indica', botanicalFamily: 'Meliaceae', otherLocalNames: [],
      identificationCertainty: 'high', identificationStatus: 'confirmed', identificationNotes: '', lifeForm: 'tree',
      generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '',
      rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '',
      uses: [{ id: randomUUID(), category: 'medicinal', reportedIndication: 'Test', plantPart: 'leaf', reportedPreparation: '', reportedAdministration: '', reportedFrequency: '', reportedPrecautions: '', notes: '' }],
      sources: [{ id: randomUUID(), type: 'direct-observation', respondentAlias: '', collectedAt: now, consent: 'not-applicable', provenanceNotes: '' }],
      location: { latitude: 3.848, longitude: 11.502, accuracy: 10, capturedAt: now, acquisitionMode: 'automatic', notes: '' },
    };
    await request(app.getHttpServer()).post(`/api/v1/surveys/${surveyId}/observations`).set('Authorization', `Bearer ${token}`)
      .send(payload).expect(201).expect(({ body }) => {
        expect(body).toMatchObject({ id: observationId, surveyId, revision: 1 });
        expect(body.uses).toHaveLength(1); expect(body.sources).toHaveLength(1); expect(body.location.latitude).toBe(3.848);
      });
    await request(app.getHttpServer()).get(`/api/v1/surveys/${surveyId}/observations`).set('Authorization', `Bearer ${token}`)
      .expect(200).expect(({ body }) => expect(body).toHaveLength(1));
  });

  it('synchronizes ten offline observations idempotently, pulls changes, detects conflict and propagates a tombstone', async () => {
    const syncedSurveyId = randomUUID();
    const surveyOperation = {
      operationId: randomUUID(), entityType: 'survey', entityId: syncedSurveyId, action: 'upsert', baseRevision: 0,
      payload: { id: syncedSurveyId, code: 'ENQ-2026-SYNC0001', title: 'Lot hors ligne', investigatorName: 'Collector Test',
        region: 'Centre', department: '', subdivision: '', locality: 'Yaoundé', objective: '', generalNotes: '', status: 'draft',
        revision: 1, createdAt: now, updatedAt: now },
    };
    const observationOperations = Array.from({ length: 10 }, (_, index) => {
      const id = randomUUID();
      return { operationId: randomUUID(), entityType: 'observation', entityId: id, action: 'upsert', baseRevision: 0,
        payload: { id, surveyId: syncedSurveyId, revision: 1, createdAt: now, updatedAt: now, localName: `Plante ${index + 1}`,
          localNameLanguage: '', presumedScientificName: '', botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown',
          identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown', generalDescription: '', leavesDescription: '',
          flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '',
          additionalNotes: '', uses: [], sources: [], location: undefined } };
    });
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [surveyOperation] }).expect(201).expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 1 }));
    const firstPush = await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: observationOperations }).expect(201);
    expect(firstPush.body.results).toHaveLength(10);
    expect(firstPush.body.results.every((item: { status: string }) => item.status === 'accepted')).toBe(true);
    const replay = await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: observationOperations }).expect(201);
    expect(replay.body).toEqual(firstPush.body);
    const count = await dataSource.query<Array<{ count: string }>>('SELECT count(*)::text AS count FROM observations WHERE survey_id = $1', [syncedSurveyId]);
    expect(count[0].count).toBe('10');

    const pull = await request(app.getHttpServer()).get('/api/v1/sync/pull?cursor=0&limit=100').set('Authorization', `Bearer ${token}`).expect(200);
    expect(pull.body.changes).toHaveLength(11);
    expect(Number(pull.body.nextCursor)).toBeGreaterThan(0);
    await request(app.getHttpServer()).get('/api/v1/sync/pull?cursor=0&limit=100').set('Authorization', `Bearer ${otherToken}`)
      .expect(200).expect(({ body }) => expect(body.changes).toHaveLength(0));

    const target = observationOperations[0];
    const firstUpdate = { ...target, operationId: randomUUID(), baseRevision: 1,
      payload: { ...target.payload, revision: 2, updatedAt: '2026-10-27T10:10:00.000Z', additionalNotes: 'Modification appareil A' } };
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [firstUpdate] }).expect(201).expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 2 }));
    const concurrent = { ...target, operationId: randomUUID(), baseRevision: 1,
      payload: { ...target.payload, revision: 2, updatedAt: '2026-10-27T10:11:00.000Z', additionalNotes: 'Modification appareil B' } };
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [concurrent] }).expect(201).expect(({ body }) => {
        expect(body.results[0]).toMatchObject({ status: 'conflict', code: 'revision_conflict', serverRevision: 2 });
        expect(body.results[0].serverSnapshot.additionalNotes).toBe('Modification appareil A');
      });

    const deletion = { operationId: randomUUID(), entityType: 'observation', entityId: target.entityId, action: 'delete', baseRevision: 2, payload: {} };
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [deletion] }).expect(201).expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 3 }));
    const afterDelete = await request(app.getHttpServer()).get(`/api/v1/sync/pull?cursor=${pull.body.nextCursor}&limit=100`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(afterDelete.body.changes.some((item: { entityId: string; action: string }) => item.entityId === target.entityId && item.action === 'delete')).toBe(true);
  });

  it('revalidates a rejected Android-shaped operation without duplicating it', async () => {
    const operationId = randomUUID();
    const entityId = randomUUID();
    const sourceId = randomUUID();
    const payload = {
      id: entityId, surveyId, revision: 1, createdAt: now, updatedAt: now, localName: 'Forme Android',
      localNameLanguage: '', presumedScientificName: '', botanicalFamily: '', otherLocalNames: [],
      identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
      generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '',
      rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '', uses: [],
      sources: [{ id: sourceId, type: 'direct-observation', respondentAlias: '', collectedAt: now,
        consent: 'not-applicable', provenanceNotes: '', observationId: entityId }],
    };
    const operation = { operationId, entityType: 'observation', entityId, action: 'upsert', baseRevision: 0, payload };
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [operation] }).expect(201)
      .expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'rejected', code: 'invalid_payload' }));
    const wireSource = Object.fromEntries(Object.entries(payload.sources[0]).filter(([key]) => key !== 'observationId'));
    const corrected = { ...operation, payload: { ...payload, sources: [wireSource] } };
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [corrected] }).expect(201)
      .expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 1 }));
    await request(app.getHttpServer()).post('/api/v1/sync/push').set('Authorization', `Bearer ${token}`)
      .send({ operations: [corrected] }).expect(201)
      .expect(({ body }) => expect(body.results[0]).toMatchObject({ status: 'accepted', serverRevision: 1 }));
    expect(await dataSource.getRepository(UserEntity).count()).toBe(3);
    const [{ count }] = await dataSource.query('SELECT COUNT(*)::int AS count FROM observations WHERE id = $1', [entityId]);
    expect(count).toBe(1);
  });

  it('uploads, verifies, replays and protects a private photo', async () => {
    const photoId = randomUUID();
    const content = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x45, 0x56, 0x2d, 0x50, 0x48, 0x4f, 0x54, 0x4f]);
    const metadata = { id: photoId, type: 'leaf', mimeType: 'image/jpeg', size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'), createdAt: now, caption: 'Photo fictive' };
    const base = `/api/v1/observations/${observationId}/photos`;
    await request(app.getHttpServer()).post(base).set('Authorization', `Bearer ${token}`).send(metadata).expect(201)
      .expect(({ body }) => expect(body).toMatchObject({ id: photoId, transferStatus: 'pending' }));
    await request(app.getHttpServer()).post(base).set('Authorization', `Bearer ${token}`).send(metadata).expect(201);
    await request(app.getHttpServer()).put(`${base}/${photoId}/content`).set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg').send(Buffer.alloc(content.length)).expect(400);
    await request(app.getHttpServer()).put(`${base}/${photoId}/content`).set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg').send(content).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ id: photoId, transferStatus: 'uploaded', sha256: metadata.sha256 }));
    await request(app.getHttpServer()).put(`${base}/${photoId}/content`).set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/jpeg').send(content).expect(200);
    const download = await request(app.getHttpServer()).get(`${base}/${photoId}/content`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(download.body as Buffer).toEqual(content);
    expect(download.headers['etag']).toBe(`"sha256-${metadata.sha256}"`);
    await request(app.getHttpServer()).get(`${base}/${photoId}/content`).set('Authorization', `Bearer ${otherToken}`).expect(403);
    const [{ count }] = await dataSource.query('SELECT COUNT(*)::int AS count FROM botanical_photos WHERE id = $1', [photoId]);
    expect(count).toBe(1);
    await request(app.getHttpServer()).delete(`${base}/${photoId}`).set('Authorization', `Bearer ${token}`).expect(204);
    await request(app.getHttpServer()).get(`${base}/${photoId}/content`).set('Authorization', `Bearer ${token}`).expect(404);
  });
});
