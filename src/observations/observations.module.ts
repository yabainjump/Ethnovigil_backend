import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ObservationEntity } from '../database/entities.js';
import { SurveysModule } from '../surveys/surveys.module.js';
import { ObservationsController } from './observations.controller.js';
import { ObservationsRepository } from './observations.repository.js';
import { ObservationsService } from './observations.service.js';

@Module({ imports: [TypeOrmModule.forFeature([ObservationEntity]), AuthModule, SurveysModule], controllers: [ObservationsController], providers: [ObservationsService, ObservationsRepository] })
export class ObservationsModule {}
