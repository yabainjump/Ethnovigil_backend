import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { appEnvironment } from '../config/environment.js';
import { databaseOptions } from './database.options.js';

@Module({ imports: [TypeOrmModule.forRootAsync({ useFactory: () => {
  const environment = appEnvironment();
  return databaseOptions(environment.databaseUrl, environment.databaseSsl);
} })] })
export class DatabaseModule {}
