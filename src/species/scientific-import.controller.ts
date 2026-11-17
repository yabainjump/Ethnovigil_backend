import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  BatchAcceptScientificImportDto,
  ListScientificImportItemsDto,
  ReviewScientificImportDto,
  StartScientificImportDto,
  PreviewScientificImportDto,
} from './scientific-import.dto.js';
import { ScientificImportService } from './scientific-import.service.js';
@Controller('v1/scientific-imports')
@UseGuards(AuthGuard, RolesGuard)
@Roles('reviewer', 'admin')
export class ScientificImportController {
  constructor(private readonly service: ScientificImportService) {}
  @Post() @Roles('admin') start(
    @Body() dto: StartScientificImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.start(dto, user);
  }
  @Post('preview') @Roles('admin') preview(@Body() dto: PreviewScientificImportDto) {
    return this.service.preview(dto);
  }
  @Get('connectors') connectors() { return this.service.connectors(); }
  @Get() list() {
    return this.service.list();
  }
  @Get('items') items(@Query() query: ListScientificImportItemsDto) {
    return this.service.items(query);
  }
  @Patch(':id/pause') @Roles('admin') pause(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.pause(id);
  }
  @Patch(':id/resume') @Roles('admin') resume(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.resume(id);
  }
  @Patch('items/batch-accept') batchAccept(
    @Body() dto: BatchAcceptScientificImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.batchAccept(dto.importId, dto.note, user);
  }
  @Patch('items/:id') review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewScientificImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.review(id, dto.decision, dto.note, user);
  }
}
