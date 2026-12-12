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
  overview(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.overview(id);
  }
}
