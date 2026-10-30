import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SpeciesController } from './species.controller.js';
import { SpeciesService } from './species.service.js';
import { ScientificImportController } from './scientific-import.controller.js';
import { ScientificImportService } from './scientific-import.service.js';
import { ScientificProvidersService } from './scientific-providers.service.js';
import { ScientificCatalogRepository } from './scientific-catalog.repository.js';
@Module({
  imports: [AuthModule],
  controllers: [SpeciesController, ScientificImportController],
  providers: [
    SpeciesService,
    ScientificImportService,
    ScientificProvidersService,
    ScientificCatalogRepository,
  ],
  exports: [SpeciesService],
})
export class SpeciesModule {}
