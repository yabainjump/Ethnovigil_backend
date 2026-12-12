import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UnauthorizedException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { AuditEventEntity, UserEntity, UserProfileEntity } from '../database/entities.js';
import { ProfilesService } from './profiles.service.js';
import type { UsersRepository } from './users.repository.js';

const USER_ID = '2d0b2e4a-6d22-4a4f-9d1a-6f4b8c4d1e01';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface Stub {
  dataSource: DataSource;
  profileRows: UserProfileEntity[];
  auditActions: string[];
}

/** Remplace les dépôts TypeORM par le minimum qu'utilise savePhoto, sans PostgreSQL. */
function stubDataSource(options: { profileRow: boolean; userActive: boolean }): Stub {
  const profileRows: UserProfileEntity[] = options.profileRow
    ? [{ userId: USER_ID, profilePhotoKey: null, profilePhotoMimeType: null } as UserProfileEntity]
    : [];
  const auditActions: string[] = [];
  const profiles = {
    findOneBy: ({ userId }: { userId: string }) =>
      Promise.resolve(profileRows.find((row) => row.userId === userId) ?? null),
    create: ({ userId }: { userId: string }) =>
      ({ userId, profilePhotoKey: null, profilePhotoMimeType: null }) as UserProfileEntity,
    save: (row: UserProfileEntity) => {
      if (!profileRows.includes(row)) profileRows.push(row);
      return Promise.resolve(row);
    },
  };
  const users = { existsBy: () => Promise.resolve(options.userActive) };
  const audit = {
    insert: (event: { action: string }) => {
      auditActions.push(event.action);
      return Promise.resolve(undefined);
    },
  };
  const dataSource = {
    getRepository: (entity: unknown) => {
      if (entity === UserProfileEntity) return profiles;
      if (entity === UserEntity) return users;
      if (entity === AuditEventEntity) return audit;
      throw new Error('Unexpected repository requested');
    },
  } as unknown as DataSource;
  return { dataSource, profileRows, auditActions };
}

describe('ProfilesService.savePhoto', () => {
  let mediaPath: string;
  let previousMediaPath: string | undefined;
  const service = (dataSource: DataSource) =>
    new ProfilesService(dataSource, {} as UsersRepository);

  beforeAll(() => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/ethnovigil_unit',
      DATABASE_SSL: 'false',
      JWT_SECRET: 'unit-jwt-secret-that-is-at-least-32-characters',
    });
  });

  beforeEach(async () => {
    mediaPath = await mkdtemp(join(tmpdir(), 'ethnovigil-profile-photo-'));
    previousMediaPath = process.env['MEDIA_STORAGE_PATH'];
    process.env['MEDIA_STORAGE_PATH'] = mediaPath;
  });

  afterEach(async () => {
    if (previousMediaPath === undefined) delete process.env['MEDIA_STORAGE_PATH'];
    else process.env['MEDIA_STORAGE_PATH'] = previousMediaPath;
    await rm(mediaPath, { recursive: true, force: true });
  });

  // Régression : un compte créé par `npm run user:create` n'a pas de ligne user_profiles,
  // et l'envoi de la photo répondait 500 au lieu d'enregistrer l'image.
  it('creates the missing profile row instead of failing', async () => {
    const stub = stubDataSource({ profileRow: false, userActive: true });
    await service(stub.dataSource).savePhoto(USER_ID, 'image/png', PNG);
    expect(stub.profileRows).toHaveLength(1);
    expect(stub.profileRows[0]).toMatchObject({
      userId: USER_ID,
      profilePhotoKey: join('profiles', `${USER_ID}.png`),
      profilePhotoMimeType: 'image/png',
    });
    expect(stub.auditActions).toEqual(['photo_update']);
    expect(await readFile(join(mediaPath, 'profiles', `${USER_ID}.png`))).toEqual(PNG);
  });

  it('stores the photo of an account that already has a profile row', async () => {
    const stub = stubDataSource({ profileRow: true, userActive: true });
    await service(stub.dataSource).savePhoto(USER_ID, 'image/png', PNG);
    expect(stub.profileRows).toHaveLength(1);
    expect(stub.profileRows[0].profilePhotoKey).toBe(join('profiles', `${USER_ID}.png`));
  });

  it('rejects an unknown or deactivated account without writing a file', async () => {
    const stub = stubDataSource({ profileRow: false, userActive: false });
    await expect(service(stub.dataSource).savePhoto(USER_ID, 'image/png', PNG)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(stub.profileRows).toHaveLength(0);
    await expect(readFile(join(mediaPath, 'profiles', `${USER_ID}.png`))).rejects.toThrow();
  });
});
