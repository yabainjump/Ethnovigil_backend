import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ReviewSynthesisDto, StartSynthesisDto } from './ai-synthesis.dto.js';
import { AiSynthesisReviewService } from './ai-synthesis-review.service.js';
import { AiSynthesisService } from './ai-synthesis.service.js';

/**
 * J10, second livrable (ADR-0034) : synthèse par plante. Réservée aux réviseurs et à l'administrateur, parce que
 * ce qu'elle produit n'entre dans un rapport qu'après leur décision. Rien n'est renvoyé qui ne soit déjà en base.
 */
@Controller('v1/ai/syntheses')
@UseGuards(AuthGuard, RolesGuard)
export class AiSynthesisController {
  constructor(
    private readonly service: AiSynthesisService,
    private readonly review: AiSynthesisReviewService,
  ) {}

  @Post() @Roles('reviewer', 'admin')
  start(@Body() input: StartSynthesisDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.start(input.speciesId, user);
  }

  @Get('configuration') @Roles('reviewer', 'admin')
  configuration() {
    return this.service.configuration();
  }

  @Get('species/:id') @Roles('reviewer', 'admin')
  async overview(@Param('id', ParseUUIDPipe) id: string) {
    return { ...this.service.configuration(), ...(await this.review.overview(id)) };
  }

  @Put(':id/review') @Roles('reviewer', 'admin')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReviewSynthesisDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.review.review(id, input.decision, input.note ?? '', user);
  }
}
