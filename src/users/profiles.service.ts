import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { appEnvironment } from '../config/environment.js';
import { AuditEventEntity, UserEntity, UserProfileEntity } from '../database/entities.js';
import { DataSource } from 'typeorm';
import { hashPassword, verifyPassword } from './password.js';
import { UsersRepository } from './users.repository.js';
import type { ChangePasswordDto, UpdateProfileDto } from './profile.dto.js';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

@Injectable()
export class ProfilesService {
  constructor(private readonly dataSource: DataSource, private readonly users: UsersRepository) {}

  async get(userId: string): Promise<Record<string, unknown>> {
    const user = await this.dataSource.getRepository(UserEntity).findOne({ where: { id: userId, active: true }, relations: { profile: true } });
    if (!user) throw new UnauthorizedException();
    const profile = user.profile ?? this.dataSource.getRepository(UserProfileEntity).create({ userId });
    return this.view(user, profile);
  }

  async update(userId: string, input: UpdateProfileDto): Promise<Record<string, unknown>> {
    const result = await this.dataSource.transaction(async (manager) => {
      const user = await manager.getRepository(UserEntity).findOneBy({ id: userId, active: true });
      if (!user) throw new UnauthorizedException();
      user.givenName = input.givenName; user.familyName = input.familyName; user.displayName = `${input.givenName} ${input.familyName}`;
      await manager.getRepository(UserEntity).save(user);
      let profile = await manager.getRepository(UserProfileEntity).findOneBy({ userId });
      profile ??= manager.getRepository(UserProfileEntity).create({ userId });
      Object.assign(profile, {
        academicTitle: input.academicTitle, institution: input.institution, department: input.department,
        professionalEmail: input.professionalEmail || null, primaryRegion: input.primaryRegion,
        secondaryRegions: unique(input.secondaryRegions), officialLanguages: unique(input.officialLanguages),
        localLanguages: unique(input.localLanguages), expertiseDomains: unique(input.expertiseDomains),
        emergencyContact: input.emergencyContact || null,
      });
      await manager.getRepository(UserProfileEntity).save(profile);
      await manager.getRepository(AuditEventEntity).insert({ actorId: userId, entityType: 'user_profile', entityId: userId, action: 'update', revision: null });
      return { user, profile };
    });
    return this.view(result.user, result.profile);
  }

  async changePassword(userId: string, input: ChangePasswordDto): Promise<void> {
    assertStrongPassword(input.newPassword);
    const user = await this.users.findForAuthenticationById(userId);
    if (!user || !await verifyPassword(input.currentPassword, user.passwordHash)) throw new UnauthorizedException('Invalid credentials');
    await this.users.updatePassword(userId, await hashPassword(input.newPassword));
    await this.dataSource.getRepository(AuditEventEntity).insert({ actorId: userId, entityType: 'user', entityId: userId, action: 'password_change', revision: null });
  }

  async savePhoto(userId: string, mimeType: string, content: Buffer): Promise<void> {
    if (content.length < 4 || content.length > 5 * 1024 * 1024) throw new BadRequestException('Invalid profile photo');
    const extension = mimeType === 'image/png' && content.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'png'
      : mimeType === 'image/jpeg' && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff ? 'jpg' : null;
    if (!extension) throw new BadRequestException('Invalid profile photo');
    // La ligne user_profiles n'existe pas pour un compte créé par `npm run user:create`
    // (administrateur, vérificateur) qui n'a jamais enregistré le formulaire de profil :
    // on la crée ici avant d'écrire le fichier, au lieu d'échouer en 500.
    const profile = await this.ownProfileRow(userId);
    const relative = join('profiles', `${userId}.${extension}`);
    const target = join(appEnvironment().mediaStoragePath, relative);
    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.tmp`;
    await writeFile(temporary, content, { flag: 'w' });
    await rename(temporary, target);
    if (profile.profilePhotoKey && profile.profilePhotoKey !== relative) await unlink(join(appEnvironment().mediaStoragePath, profile.profilePhotoKey)).catch(() => undefined);
    profile.profilePhotoKey = relative; profile.profilePhotoMimeType = mimeType;
    await this.dataSource.getRepository(UserProfileEntity).save(profile);
    await this.dataSource.getRepository(AuditEventEntity).insert({ actorId: userId, entityType: 'user_profile', entityId: userId, action: 'photo_update', revision: null });
  }

  async photo(userId: string): Promise<{ content: Buffer; mimeType: string }> {
    const profile = await this.dataSource.getRepository(UserProfileEntity).findOneBy({ userId });
    if (!profile?.profilePhotoKey || !profile.profilePhotoMimeType) throw new BadRequestException('Profile photo unavailable');
    return { content: await readFile(join(appEnvironment().mediaStoragePath, profile.profilePhotoKey)), mimeType: profile.profilePhotoMimeType };
  }

  private async ownProfileRow(userId: string): Promise<UserProfileEntity> {
    const profiles = this.dataSource.getRepository(UserProfileEntity);
    const existing = await profiles.findOneBy({ userId });
    if (existing) return existing;
    if (!await this.dataSource.getRepository(UserEntity).existsBy({ id: userId, active: true })) throw new UnauthorizedException();
    return profiles.save(profiles.create({ userId }));
  }

  private view(user: UserEntity, profile: UserProfileEntity): Record<string, unknown> {
    return {
      id: user.id, phoneE164: user.phoneE164, email: user.email, displayName: user.displayName, givenName: user.givenName,
      familyName: user.familyName, role: user.role, academicTitle: profile.academicTitle ?? '', institution: profile.institution ?? '',
      department: profile.department ?? '', professionalEmail: profile.professionalEmail ?? '', primaryRegion: profile.primaryRegion ?? '',
      secondaryRegions: profile.secondaryRegions ?? [], officialLanguages: profile.officialLanguages ?? [], localLanguages: profile.localLanguages ?? [],
      expertiseDomains: profile.expertiseDomains ?? [], emergencyContact: profile.emergencyContact ?? '',
      professionalStatus: profile.professionalStatus ?? 'unverified', profilePhotoAvailable: Boolean(profile.profilePhotoKey),
    };
  }
}

function unique(values: string[]): string[] { return [...new Set(values.map((value) => value.trim()).filter(Boolean))].slice(0, 30); }
function assertStrongPassword(password: string): void {
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) throw new BadRequestException('Password does not meet security requirements');
}
