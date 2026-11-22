import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { InsilicoSettingsDto, ManualMetaboliteDto, ReviewEvidenceDto, StartPhytochemistryDto } from './insilico.dto.js';
import { InsilicoService } from './insilico.service.js';

/**
 * Analyse in silico, moteur phytochimique (J7). Lancement : tout utilisateur connecté (quotas) ; revue des relations
 * plante–métabolite et réglage des quotas : réviseurs et administrateur. Le calcul est fait par le worker Python.
 */
@Controller('v1/insilico')
@UseGuards(AuthGuard, RolesGuard)
export class InsilicoController {
  constructor(private readonly service: InsilicoService) {}

  @Get('species/:id') overview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.overview(id, user);
  }

  @Post('analyses') start(@Body() input: StartPhytochemistryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.startPhytochemistry(input, user);
  }

  @Post('manual-metabolites') manual(@Body() input: ManualMetaboliteDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.manualMetabolite(input, user);
  }

  @Patch('analyses/:id/cancel') cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.cancel(id, user);
  }

  @Patch('evidence/review') @Roles('reviewer', 'admin') review(@Body() input: ReviewEvidenceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.review(input, user);
  }

  @Get('settings') @Roles('admin') settings() { return this.service.settings(); }

  @Patch('settings') @Roles('admin') updateSettings(@Body() input: InsilicoSettingsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateSettings(input, user);
  }
}
