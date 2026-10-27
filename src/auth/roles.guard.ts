import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '../database/entities.js';
import type { AuthenticatedRequest } from './auth.types.js';
import { ROLES_KEY } from './auth.decorators.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const role = context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role;
    if (!role || !roles.includes(role)) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
