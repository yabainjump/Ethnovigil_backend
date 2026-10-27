import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { UserRole } from '../database/entities.js';
import type { AuthenticatedRequest, AuthenticatedUser } from './auth.types.js';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser =>
  context.switchToHttp().getRequest<AuthenticatedRequest>().user);
