import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { AppEnvironment } from './config/environment.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

export function configureApplication(app: INestApplication, environment: AppEnvironment): void {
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
