import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { appEnvironment } from '../config/environment.js';
import { hashPassword, verifyPassword } from '../users/password.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuditEventEntity, UserEntity, UserProfileEntity } from '../database/entities.js';
import type { AccessTokenPayload, AuthenticatedUser } from './auth.types.js';
import type { RegisterDto } from './auth.dto.js';
import { AuthRateLimiter } from './auth-rate-limiter.service.js';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersRepository, private readonly jwt: JwtService, private readonly dataSource: DataSource, private readonly limiter: AuthRateLimiter) {}

  async register(input: RegisterDto, ip: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    this.limiter.consume(ip, input.phoneE164);
    if (!input.termsAccepted || await this.users.existsByPhone(input.phoneE164)) throw new ConflictException('Registration unavailable');
    assertStrongPassword(input.password);
    const id = randomUUID();
    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(UserEntity).insert({
          id, email: null, phoneE164: input.phoneE164, givenName: input.givenName, familyName: input.familyName,
          displayName: `${input.givenName} ${input.familyName}`, passwordHash: await hashPassword(input.password),
          role: 'collector', active: true, termsAcceptedAt: new Date(), termsVersion: '2026-10',
        });
        await manager.getRepository(UserProfileEntity).insert({ userId: id });
        await manager.getRepository(AuditEventEntity).insert({ actorId: id, entityType: 'user', entityId: id, action: 'register', revision: 1 });
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Registration unavailable');
      throw error;
    }
    this.limiter.reset(ip, input.phoneE164);
    return this.issueToken(id, 'collector');
  }

  async login(identifier: string, password: string, ip: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    this.limiter.consume(ip, identifier);
    const user = await this.users.findForAuthentication(identifier);
    if (!user || !await verifyPassword(password, user.passwordHash)) throw new UnauthorizedException('Invalid credentials');
    this.limiter.reset(ip, identifier);
    return this.issueToken(user.id, user.role);
  }

  private async issueToken(userId: string, role: 'collector' | 'reviewer' | 'admin'): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    const environment = appEnvironment();
    const payload: AccessTokenPayload = { sub: userId, role, iss: 'ethnovigil-api', aud: 'ethnovigil-app' };
    const accessToken = await this.jwt.signAsync(payload, { secret: environment.jwtSecret, expiresIn: environment.jwtExpiresInSeconds });
    return { accessToken, tokenType: 'Bearer', expiresIn: environment.jwtExpiresInSeconds };
  }
  me(user: AuthenticatedUser): AuthenticatedUser { return user; }
}

function assertStrongPassword(password: string): void {
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw new ConflictException('Registration unavailable');
  }
}
