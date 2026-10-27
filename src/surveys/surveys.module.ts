import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { SurveyEntity } from '../database/entities.js';
import { SurveysController } from './surveys.controller.js';
import { SurveysRepository } from './surveys.repository.js';
import { SurveysService } from './surveys.service.js';

@Module({ imports: [TypeOrmModule.forFeature([SurveyEntity]), AuthModule], controllers: [SurveysController], providers: [SurveysService, SurveysRepository], exports: [SurveysService] })
export class SurveysModule {}
