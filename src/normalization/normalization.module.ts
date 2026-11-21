import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { NormalizedTermEntity } from '../database/entities.js';
import { NormalizationController, NormalizedTermsController } from './normalization.controller.js';
import { NormalizationRepository } from './normalization.repository.js';
import { NormalizationService } from './normalization.service.js';

@Module({ imports: [TypeOrmModule.forFeature([NormalizedTermEntity]), AuthModule], controllers: [NormalizedTermsController, NormalizationController], providers: [NormalizationService, NormalizationRepository] })
export class NormalizationModule {}
