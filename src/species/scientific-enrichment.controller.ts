import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  ListScientificEnrichmentResultsDto,
  PreviewScientificEnrichmentDto,
  ReviewScientificEnrichmentDto,
  StartScientificEnrichmentDto,
} from './scientific-enrichment.dto.js';
import { ScientificEnrichmentService } from './scientific-enrichment.service.js';

@Controller('v1/scientific-enrichments')
@UseGuards(AuthGuard, RolesGuard)
@Roles('reviewer', 'admin')
export class ScientificEnrichmentController {
  constructor(private readonly service: ScientificEnrichmentService) {}

  @Get('dashboard') dashboard() { return this.service.dashboard(); }
  @Get('results') results(@Query() query: ListScientificEnrichmentResultsDto) { return this.service.results(query); }
  @Get() jobs() { return this.service.jobs(); }
  @Post('preview') @Roles('admin') preview(@Body() dto: PreviewScientificEnrichmentDto) { return this.service.preview(dto); }
  @Post() @Roles('admin') start(@Body() dto: StartScientificEnrichmentDto, @CurrentUser() user: AuthenticatedUser) { return this.service.start(dto, user); }
  @Patch('results/:id/review') review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewScientificEnrichmentDto, @CurrentUser() user: AuthenticatedUser) { return this.service.review(id, dto.decision, dto.note, user); }
  @Patch(':id/pause') @Roles('admin') pause(@Param('id', ParseUUIDPipe) id: string) { return this.service.pause(id); }
  @Patch(':id/resume') @Roles('admin') resume(@Param('id', ParseUUIDPipe) id: string) { return this.service.resume(id); }
  @Patch(':id/cancel') @Roles('admin') cancel(@Param('id', ParseUUIDPipe) id: string) { return this.service.cancel(id); }
  @Patch(':id/retry-errors') @Roles('admin') retryErrors(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) { return this.service.retryErrors(id, user); }
}
