import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SpeciesController } from './species.controller.js';
import { SpeciesService } from './species.service.js';
import { ScientificImportController } from './scientific-import.controller.js';
import { ScientificImportService } from './scientific-import.service.js';
import { ScientificProvidersService } from './scientific-providers.service.js';
import { ScientificCatalogRepository } from './scientific-catalog.repository.js';
import { ProviderHttpService } from './connectors/provider-http.service.js';
import { GbifConnector } from './connectors/gbif.connector.js';
import { InaturalistConnector } from './connectors/inaturalist.connector.js';
import { WikimediaConnector } from './connectors/wikimedia.connector.js';
import { CrossrefConnector, EuropePmcConnector, PubmedConnector } from './connectors/bibliography.connectors.js';
import { CatalogPackageController } from './catalog-package.controller.js';
import { CatalogPackageService } from './catalog-package.service.js';
import { ScientificEnrichmentController } from './scientific-enrichment.controller.js';
import { ScientificEnrichmentRepository } from './scientific-enrichment.repository.js';
import { ScientificEnrichmentService } from './scientific-enrichment.service.js';
@Module({
  imports: [AuthModule],
  controllers: [SpeciesController, ScientificImportController, ScientificEnrichmentController, CatalogPackageController],
  providers: [
    SpeciesService,
    ScientificImportService,
    ScientificProvidersService,
    ScientificCatalogRepository,
    ProviderHttpService,
    GbifConnector,
    InaturalistConnector,
    WikimediaConnector,
    EuropePmcConnector,
    PubmedConnector,
    CrossrefConnector,
    ScientificEnrichmentRepository,
    ScientificEnrichmentService,
    CatalogPackageService,
  ],
  exports: [SpeciesService, CatalogPackageService],
})
export class SpeciesModule {}
