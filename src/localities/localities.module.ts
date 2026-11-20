import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { LocalityEntity } from '../database/entities.js';
import { LocalitiesController } from './localities.controller.js';
import { LocalitiesRepository } from './localities.repository.js';
import { LocalitiesService } from './localities.service.js';

@Module({ imports: [TypeOrmModule.forFeature([LocalityEntity]), AuthModule], controllers: [LocalitiesController], providers: [LocalitiesService, LocalitiesRepository] })
export class LocalitiesModule {}
