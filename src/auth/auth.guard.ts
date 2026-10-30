import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { appEnvironment } from '../config/environment.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AccessTokenPayload, AuthenticatedRequest } from './auth.types.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly users: UsersRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Authentication required');
    try {
      const environment = appEnvironment();
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: environment.jwtSecret, issuer: 'ethnovigil-api', audience: 'ethnovigil-app',
      });
      const user = await this.users.findActiveById(payload.sub);
      if (!user || user.role !== payload.role) throw new UnauthorizedException('Invalid access token');
      request.user = { id: user.id, email: user.email, phoneE164: user.phoneE164, displayName: user.displayName, role: user.role };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
