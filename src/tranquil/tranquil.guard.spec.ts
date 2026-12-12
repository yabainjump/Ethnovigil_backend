import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import type { AppEnvironment } from '../config/environment.js';
import { AiQuotaService } from '../ai/ai-quota.service.js';
import { InsilicoService } from '../insilico/insilico.service.js';
import { CatalogPackageService } from '../species/catalog-package.service.js';
import { configureApplication } from '../app.setup.js';
import { TranquilController } from './tranquil.controller.js';
import { TranquilGuard } from './tranquil.guard.js';
import { TranquilService } from './tranquil.service.js';

/** `AuthGuard` doublé : soit il refuse comme pour un jeton absent, soit il admet un rôle donné. */
function stubAuthGuard(role: string | null): Pick<AuthGuard, 'canActivate'> {
  return {
    canActivate(context: ExecutionContext) {
      if (!role) throw new UnauthorizedException('Authentication required');
      context.switchToHttp().getRequest<AuthenticatedRequest>().user = {
        id: '00000000-0000-4000-8000-000000000001', email: null, phoneE164: null, displayName: 'Test', role: role as 'collector',
      };
      return Promise.resolve(true);
    },
  };
}

async function bootApplication(role: string | null): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [TranquilController],
    providers: [
      TranquilGuard,
      { provide: AuthGuard, useValue: stubAuthGuard(role) },
      { provide: TranquilService, useValue: { overview: () => Promise.resolve({ ok: true }) } },
      { provide: InsilicoService, useValue: {} },
      { provide: CatalogPackageService, useValue: {} },
      { provide: AiQuotaService, useValue: {} },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  configureApplication(app, { corsOrigins: ['https://example.test'] } as AppEnvironment);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

/** Corps de réponse débarrassé de ce qui varie d'une adresse à l'autre : l'horodatage et le chemin demandé. */
function shape(body: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...body };
  delete rest['timestamp'];
  delete rest['path'];
  return rest;
}

describe('console /tranquil : un refus ne se distingue pas d\'une adresse inexistante', () => {
  let app: NestFastifyApplication | undefined;
  afterEach(async () => { await app?.close(); app = undefined; });

  it('répond comme une adresse inconnue quand aucun jeton valide n\'est fourni', async () => {
    app = await bootApplication(null);
    const refused = await request(app.getHttpServer()).get('/api/v1/tranquil/overview');
    const unknown = await request(app.getHttpServer()).get('/api/v1/adresse-qui-n-existe-pas');

    expect(refused.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(shape(refused.body as Record<string, unknown>)).toEqual(shape(unknown.body as Record<string, unknown>));
    // Aucune trace de l'authentification ni du rôle ne doit transparaître.
    expect(JSON.stringify(refused.body)).not.toMatch(/auth|role|permission|forbidden/i);
  });

  it('répond de même à un compte connecté qui n\'est pas administrateur', async () => {
    app = await bootApplication('reviewer');
    const refused = await request(app.getHttpServer()).get('/api/v1/tranquil/overview');
    const unknown = await request(app.getHttpServer()).get('/api/v1/adresse-qui-n-existe-pas');

    expect(refused.status).toBe(404);
    expect(shape(refused.body as Record<string, unknown>)).toEqual(shape(unknown.body as Record<string, unknown>));
  });

  it('laisse passer un administrateur', async () => {
    app = await bootApplication('admin');
    const response = await request(app.getHttpServer()).get('/api/v1/tranquil/overview');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});
