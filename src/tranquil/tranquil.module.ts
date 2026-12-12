import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { InsilicoModule } from '../insilico/insilico.module.js';
import { SpeciesModule } from '../species/species.module.js';
import { TranquilController } from './tranquil.controller.js';
import { TranquilGuard } from './tranquil.guard.js';
import { TranquilRepository } from './tranquil.repository.js';
import { TranquilService } from './tranquil.service.js';

/**
 * Console d'administration (ADR-0032). Elle n'a aucune table ni aucun service métier propre : elle lit les tables des
 * autres modules et réutilise leurs services pour agir (quotas in silico, paquets du catalogue).
 */
@Module({
  imports: [AuthModule, InsilicoModule, SpeciesModule],
  controllers: [TranquilController],
  providers: [TranquilService, TranquilRepository, TranquilGuard],
})
export class TranquilModule {}
