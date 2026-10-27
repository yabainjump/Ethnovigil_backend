import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateObservationDto } from './observation.dto.js';
import { ObservationsService } from './observations.service.js';

@Controller('v1/surveys/:surveyId/observations')
@UseGuards(AuthGuard, RolesGuard)
export class ObservationsController {
  constructor(private readonly observations: ObservationsService) {}
  @Get() list(@Param('surveyId', ParseUUIDPipe) surveyId: string, @CurrentUser() user: AuthenticatedUser) { return this.observations.list(surveyId, user); }
  @Get(':id') get(@Param('surveyId', ParseUUIDPipe) surveyId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) { return this.observations.get(surveyId, id, user); }
  @Post() @Roles('collector', 'admin') create(@Param('surveyId', ParseUUIDPipe) surveyId: string, @Body() input: CreateObservationDto, @CurrentUser() user: AuthenticatedUser) { return this.observations.create(surveyId, input, user); }
}
