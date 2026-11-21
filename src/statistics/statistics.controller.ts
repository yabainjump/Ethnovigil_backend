import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { StatisticsQueryDto } from './statistics.dto.js';
import { StatisticsService } from './statistics.service.js';

/** Statistiques descriptives J6 (ADR-0023) : périmètre fixé par le rôle, jamais par un paramètre du client. */
@Controller('v1/statistics')
@UseGuards(AuthGuard, RolesGuard)
export class StatisticsController {
  constructor(private readonly statistics: StatisticsService) {}
  @Get() compute(@CurrentUser() user: AuthenticatedUser, @Query() filters: StatisticsQueryDto) { return this.statistics.compute(user, filters); }
}
