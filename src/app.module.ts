import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SurveysModule } from './surveys/surveys.module.js';
import { ObservationsModule } from './observations/observations.module.js';
import { SyncModule } from './sync/sync.module.js';
import { PhotosModule } from './photos/photos.module.js';
import { UsersModule } from './users/users.module.js';
import { AccreditationsModule } from './accreditations/accreditations.module.js';
import { SpeciesModule } from './species/species.module.js';
import { ValidationModule } from './validation/validation.module.js';
import { AiModule } from './ai/ai.module.js';
import { LocalitiesModule } from './localities/localities.module.js';
import { StatisticsModule } from './statistics/statistics.module.js';
import { NormalizationModule } from './normalization/normalization.module.js';
import { LiteratureModule } from './literature/literature.module.js';
import { InsilicoModule } from './insilico/insilico.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { TranquilModule } from './tranquil/tranquil.module.js';

@Module({
  imports: [DatabaseModule, HealthModule, AuthModule, UsersModule, AccreditationsModule, SpeciesModule, ValidationModule, AiModule, LocalitiesModule, StatisticsModule, NormalizationModule, LiteratureModule, InsilicoModule, SurveysModule, ObservationsModule, SyncModule, PhotosModule, ReportsModule, TranquilModule],
})
export class AppModule {}
