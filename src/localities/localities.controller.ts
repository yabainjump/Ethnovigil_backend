import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateLocalityDto, UpdateLocalityDto } from './locality.dto.js';
import { LocalitiesService } from './localities.service.js';

/** Localités proposées (ADR-0021) : lecture par tout compte connecté, modification réservée à l'administrateur. */
@Controller('v1/localities')
@UseGuards(AuthGuard, RolesGuard)
export class LocalitiesController {
  constructor(private readonly localities: LocalitiesService) {}
  @Get() list() { return this.localities.list(false); }
  @Get('all') @Roles('admin') listAll() { return this.localities.list(true); }
  @Post() @Roles('admin') create(@Body() input: CreateLocalityDto, @CurrentUser() user: AuthenticatedUser) { return this.localities.create(input, user); }
  @Patch(':id') @Roles('admin') update(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateLocalityDto, @CurrentUser() user: AuthenticatedUser) { return this.localities.update(id, input, user); }
}
