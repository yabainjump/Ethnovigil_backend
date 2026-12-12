import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { StartExtractionDto } from './ai-extraction.dto.js';
import { AiExtractionService } from './ai-extraction.service.js';

/**
 * J10 (ADR-0034) : aide documentaire. Réservée aux réviseurs et à l'administrateur, parce que ce qu'elle produit
 * entre dans la file de revue qu'eux seuls traitent. Rien n'est renvoyé qui ne soit déjà en base.
 */
@Controller('v1/ai/extractions')
@UseGuards(AuthGuard, RolesGuard)
export class AiExtractionController {
  constructor(private readonly service: AiExtractionService) {}

  @Post() @Roles('reviewer', 'admin')
  start(@Body() input: StartExtractionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.start(input.speciesId, input.sourceId, user);
  }

  @Get('species/:id') @Roles('reviewer', 'admin')
  async overview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    // Le quota accompagne l'aperçu : l'écran peut dire ce qui reste avant qu'un refus ne surprenne (point 9).
    const [overview, quota] = await Promise.all([this.service.overview(id), this.service.quotaFor(user.id)]);
    return { ...overview, quota };
  }
}
