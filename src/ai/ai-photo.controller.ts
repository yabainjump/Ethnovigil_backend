import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { StartPhotoIdentificationDto } from './ai-photo.dto.js';
import { AiPhotoService } from './ai-photo.service.js';

/**
 * J11 (ADR-0035) : l'identification assistée s'adresse à l'enquêteur devant la plante, donc au collecteur
 * propriétaire de l'enquête. Le réviseur lit — il doit savoir qu'une proposition vient d'une machine (point 10) —
 * mais ne lance rien : ce n'est pas lui qui a recueilli l'accord du répondant.
 */
@Controller('v1/ai/photo-identifications')
@UseGuards(AuthGuard, RolesGuard)
export class AiPhotoController {
  constructor(private readonly service: AiPhotoService) {}

  @Post() @Roles('collector', 'admin')
  start(@Body() input: StartPhotoIdentificationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.start(input.observationId, input.photoId, user);
  }

  @Get('observations/:id')
  async overview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    const [overview, quota] = await Promise.all([
      this.service.overview(id, user),
      this.service.quotaFor(user.id),
    ]);
    return { ...overview, quota };
  }
}
