import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateSurveyDto, UpdateSurveyDto } from './survey.dto.js';
import { SurveysService } from './surveys.service.js';

@Controller('v1/surveys')
@UseGuards(AuthGuard, RolesGuard)
export class SurveysController {
  constructor(private readonly surveys: SurveysService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.surveys.list(user); }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) { return this.surveys.get(id, user); }
  @Post() @Roles('collector', 'admin') create(@Body() input: CreateSurveyDto, @CurrentUser() user: AuthenticatedUser) { return this.surveys.create(input, user); }
  @Patch(':id') @Roles('collector', 'admin') update(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateSurveyDto, @CurrentUser() user: AuthenticatedUser) { return this.surveys.update(id, input, user); }
}
