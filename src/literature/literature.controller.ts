import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { LiteratureService } from './literature.service.js';

/** Comparaison terrain/littérature et pistes à investiguer (ADR-0025) : toute l'étude, réviseurs et administrateur. */
@Controller('v1/literature')
@UseGuards(AuthGuard, RolesGuard)
export class LiteratureController {
  constructor(private readonly literature: LiteratureService) {}
  @Get('species') @Roles('reviewer', 'admin') overview() { return this.literature.overview(); }
  @Get('species/:id') @Roles('reviewer', 'admin') comparison(@Param('id', ParseUUIDPipe) id: string) { return this.literature.comparison(id); }
  @Get('signals') @Roles('reviewer', 'admin') signals() { return this.literature.signals(); }
}
