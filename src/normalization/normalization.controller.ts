import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { ApplyNormalizationDto, CreateNormalizedTermDto, UpdateNormalizedTermDto } from './normalization.dto.js';
import { NormalizationService } from './normalization.service.js';

/** Dictionnaire (ADR-0024) : lecture par tout compte connecté, pour proposer hors ligne; modification par l'administrateur. */
@Controller('v1/normalized-terms')
@UseGuards(AuthGuard, RolesGuard)
export class NormalizedTermsController {
  constructor(private readonly normalization: NormalizationService) {}
  @Get() list() { return this.normalization.listTerms(false); }
  @Get('all') @Roles('admin') listAll() { return this.normalization.listTerms(true); }
  @Post() @Roles('admin') create(@Body() input: CreateNormalizedTermDto, @CurrentUser() user: AuthenticatedUser) { return this.normalization.createTerm(input, user); }
  @Patch(':id') @Roles('admin') update(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateNormalizedTermDto, @CurrentUser() user: AuthenticatedUser) { return this.normalization.updateTerm(id, input, user); }
}

/** Harmonisation des termes de toute l'étude par un réviseur ou l'administrateur (ADR-0024). */
@Controller('v1/normalization')
@UseGuards(AuthGuard, RolesGuard)
export class NormalizationController {
  constructor(private readonly normalization: NormalizationService) {}
  @Get('terms') @Roles('reviewer', 'admin') terms() { return this.normalization.harmonizationRows(); }
  @Post('apply') @HttpCode(200) @Roles('reviewer', 'admin') apply(@Body() input: ApplyNormalizationDto, @CurrentUser() user: AuthenticatedUser) { return this.normalization.apply(input, user); }
}
