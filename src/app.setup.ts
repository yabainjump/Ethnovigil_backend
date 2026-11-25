import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { AppEnvironment } from './config/environment.js';
import { MAX_RESULTS_BYTES } from './insilico/toxicity.service.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

const MAX_PHOTO_SIZE = 12 * 1024 * 1024;

export function configureApplication(app: INestApplication, environment: AppEnvironment): void {
  const fastify = app.getHttpAdapter().getInstance() as { addContentTypeParser: (types: string[], options: object, parser: (request: unknown, body: Buffer, done: (error: Error | null, value?: Buffer) => void) => void) => void };
  fastify.addContentTypeParser(['image/jpeg', 'image/png', 'application/pdf'], { parseAs: 'buffer', bodyLimit: MAX_PHOTO_SIZE }, (_request, body, done) => done(null, body));
  // Fichiers de résultats toxicologiques déposés par un chercheur (J8) : texte, bien plus petits qu'une photographie.
  fastify.addContentTypeParser(['text/csv', 'text/plain', 'text/tab-separated-values'], { parseAs: 'buffer', bodyLimit: MAX_RESULTS_BYTES }, (_request, body, done) => done(null, body));
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: environment.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: false,
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new HttpExceptionFilter(app.get(HttpAdapterHost)));
  app.enableShutdownHooks();
}
