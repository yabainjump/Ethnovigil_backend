import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateCatalogPackageDto } from './catalog-package.dto.js';
import { CatalogPackageService } from './catalog-package.service.js';

@Controller('v1/catalog-packages')
@UseGuards(AuthGuard, RolesGuard)
export class CatalogPackageController {
  constructor(private readonly service: CatalogPackageService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.service.list(user); }
  @Post() @Roles('admin') create(@Body() dto: CreateCatalogPackageDto, @CurrentUser() user: AuthenticatedUser) { return this.service.create(dto, user); }
  @Patch(':id/publish') @Roles('admin') publish(@Param('id', ParseUUIDPipe) id: string) { return this.service.publish(id); }
  @Get(':id/species') species(@Param('id', ParseUUIDPipe) id: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.service.species(id, Number(page ?? 1), Number(pageSize ?? 50));
  }
  /** Relations plante–métabolite acceptées des espèces du paquet, pour la consultation hors ligne (ADR-0026). */
  @Get(':id/phytochemistry') phytochemistry(@Param('id', ParseUUIDPipe) id: string, @Query('page') page?: string) {
    return this.service.phytochemistry(id, Number(page ?? 1));
  }
}
