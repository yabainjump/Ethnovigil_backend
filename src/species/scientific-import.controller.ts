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
  ReviewScientificImportDto,
  StartScientificImportDto,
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
    return this.service.start(dto.names, user);
  }
  @Get() list() {
    return this.service.list();
  }
  @Get('items') items(@Query('importId') importId?: string) {
    return this.service.items(importId);
  }
  @Patch('items/:id') review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewScientificImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.review(id, dto.decision, dto.note, user);
  }
}
