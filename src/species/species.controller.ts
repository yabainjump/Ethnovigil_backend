import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  CreateAssertionDto,
  ReviewCatalogItemDto,
  SetAuthorizedAbstractDto,
  SpeciesDto,
  SpeciesImportDto,
  SpeciesValidationDto,
} from './species.dto.js';
import { SpeciesService } from './species.service.js';
@Controller('v1/species')
@UseGuards(AuthGuard, RolesGuard)
export class SpeciesController {
  constructor(private readonly service: SpeciesService) {}
  @Get() list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('search') search?: string,
    @Query('family') family?: string,
    @Query('genus') genus?: string,
    @Query('localName') localName?: string,
    @Query('region') region?: string,
    @Query('hasPhoto') hasPhoto?: string,
    @Query('documented') documented?: string,
    @Query('source') source?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.list(user, {
      search,
      family,
      genus,
      localName,
      region,
      hasPhoto: hasPhoto === 'true',
      documented: documented === 'true',
      source,
      status,
      page: Number(page ?? 1),
      pageSize: Number(pageSize ?? 30),
    });
  }
  @Get('coverage/report') @Roles('reviewer', 'admin') coverage() {
    return this.service.coverage();
  }
  @Get(':id/comparison') comparison(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.comparison(id, user);
  }
  @Get(':id') get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.get(id, user);
  }
  @Post() @Roles('admin') create(
    @Body() input: SpeciesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.create(input, user);
  }
  @Patch(':id') @Roles('admin') update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SpeciesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.update(id, input, user);
  }
  // Validation, remise en brouillon ou retrait d'une fiche, auditée (ADR-0029).
  @Patch(':id/validation') @Roles('reviewer', 'admin') validation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: SpeciesValidationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.setValidation(id, input, user);
  }
  @Post(':id/assertions') @Roles('reviewer', 'admin') assertion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CreateAssertionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.createAssertion(id, input, user);
  }
  @Patch(':id/images/:imageId') @Roles('reviewer', 'admin') imageReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() input: ReviewCatalogItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.reviewImage(id, imageId, input, user);
  }
  @Patch(':id/assertions/:assertionId')
  @Roles('reviewer', 'admin')
  assertionReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assertionId', ParseUUIDPipe) assertionId: string,
    @Body() input: ReviewCatalogItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.reviewAssertion(id, assertionId, input, user);
  }
  /** J10 (ADR-0034) : seul un réviseur peut saisir le résumé autorisé d'une source, et il en atteste les droits. */
  @Put('sources/:sourceId/abstract') @Roles('reviewer', 'admin') sourceAbstract(
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Body() input: SetAuthorizedAbstractDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.setAuthorizedAbstract(sourceId, input, user);
  }
  @Patch('sources/:sourceId/review') @Roles('reviewer', 'admin') sourceReview(
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Body() input: ReviewCatalogItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.reviewSource(sourceId, input, user);
  }
  @Post('import/batch') @Roles('admin') import(
    @Body() input: SpeciesImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.import(input.items, user);
  }
}
