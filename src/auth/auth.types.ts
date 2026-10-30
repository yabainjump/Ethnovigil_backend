import type { FastifyRequest } from 'fastify';
import type { UserRole } from '../database/entities.js';

export interface AuthenticatedUser { id: string; email: string | null; phoneE164: string | null; displayName: string; role: UserRole }
export interface AuthenticatedRequest extends FastifyRequest { user: AuthenticatedUser }
export interface AccessTokenPayload { sub: string; role: UserRole; iss: 'ethnovigil-api'; aud: 'ethnovigil-app' }
