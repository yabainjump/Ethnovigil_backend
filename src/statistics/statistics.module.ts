import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StatisticsController } from './statistics.controller.js';
import { StatisticsRepository } from './statistics.repository.js';
import { StatisticsService } from './statistics.service.js';

@Module({ imports: [AuthModule], controllers: [StatisticsController], providers: [StatisticsService, StatisticsRepository] })
export class StatisticsModule {}
