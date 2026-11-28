import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ReviewReportDto } from './reports.dto.js';
import { ReportsService } from './reports.service.js';

/**
 * Rapports scientifiques par plante (J8.1, ADR-0030). Réservés aux réviseurs et à l'administrateur : un rapport
 * agrège les enquêtes de toute l'étude, qu'un collecteur ne voit pas.
 */
@Controller('v1')
@UseGuards(AuthGuard, RolesGuard)
@Roles('reviewer', 'admin')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('species/:id/reports') list(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.list(id);
  }

  @Post('species/:id/reports') generate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.generate(id, user);
  }

  @Patch('reports/:id/review') review(@Param('id', ParseUUIDPipe) id: string, @Body() input: ReviewReportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.review(id, input, user);
  }

  @Get('reports/:id/pdf') pdf(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) response: FastifyReply) {
    return this.send(id, 'pdf', response);
  }

  @Get('reports/:id/csv') csv(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) response: FastifyReply) {
    return this.send(id, 'csv', response);
  }

  private async send(id: string, kind: 'pdf' | 'csv', response: FastifyReply) {
    const file = await this.service.file(id, kind);
    response.header('Content-Type', file.mimeType);
    response.header('Content-Length', file.bytes);
    response.header('ETag', `"sha256-${file.sha256}"`);
    response.header('Cache-Control', 'private, no-store');
    response.header('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return new StreamableFile(file.stream as never);
  }
}
