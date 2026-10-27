import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { appEnvironment } from '../config/environment.js';
import { verifyPassword } from '../users/password.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AccessTokenPayload, AuthenticatedUser } from './auth.types.js';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersRepository, private readonly jwt: JwtService) {}
  async login(email: string, password: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    const user = await this.users.findForAuthentication(email);
    if (!user || !await verifyPassword(password, user.passwordHash)) throw new UnauthorizedException('Invalid credentials');
    const environment = appEnvironment();
    const payload: AccessTokenPayload = { sub: user.id, role: user.role, iss: 'ethnovigil-api', aud: 'ethnovigil-app' };
    const accessToken = await this.jwt.signAsync(payload, { secret: environment.jwtSecret, expiresIn: environment.jwtExpiresInSeconds });
    return { accessToken, tokenType: 'Bearer', expiresIn: environment.jwtExpiresInSeconds };
  }
  me(user: AuthenticatedUser): AuthenticatedUser { return user; }
}
