import type { DataSourceOptions } from 'typeorm';
import { DATABASE_ENTITIES } from './entities.js';
import { InitialSchema1761540000000 } from './migrations/1761540000000-initial-schema.js';
import { OfflineSync1761543600000 } from './migrations/1761543600000-offline-sync.js';
import { IdentityProfiles1761811200000 } from './migrations/1761811200000-identity-profiles.js';
import { Jalon4Science1761814800000 } from './migrations/1761814800000-jalon4-science.js';
import { Jalon4SpeciesConstraints1761818400000 } from './migrations/1761818400000-jalon4-species-constraints.js';
import { ScientificCatalog1761825600000 } from './migrations/1761825600000-scientific-catalog.js';
import { ExtensibleScientificCatalog1761832800000 } from './migrations/1761832800000-extensible-scientific-catalog.js';
import { ScientificEnrichment1762100000000 } from './migrations/1762100000000-scientific-enrichment.js';
import { AdverseManifestations1763400000000 } from './migrations/1763400000000-adverse-manifestations.js';
import { FieldSheet1763600000000 } from './migrations/1763600000000-field-sheet.js';
import { Localities1763700000000 } from './migrations/1763700000000-localities.js';
import { TermNormalization1763800000000 } from './migrations/1763800000000-term-normalization.js';
import { LiteratureTerms1763900000000 } from './migrations/1763900000000-literature-terms.js';
import { Phytochemistry1764000000000 } from './migrations/1764000000000-phytochemistry.js';
import { Toxicity1764100000000 } from './migrations/1764100000000-toxicity.js';
import { SpeciesValidation1764200000000 } from './migrations/1764200000000-species-validation.js';
import { SpeciesReports1764300000000 } from './migrations/1764300000000-species-reports.js';
import { ReferenceCheck1764400000000 } from './migrations/1764400000000-reference-check.js';
import { AiDocumentary1764500000000 } from './migrations/1764500000000-ai-documentary.js';
import { AiSynthesis1764600000000 } from './migrations/1764600000000-ai-synthesis.js';
import { AiQuota1764700000000 } from './migrations/1764700000000-ai-quota.js';
import { PhotoIdentification1764800000000 } from './migrations/1764800000000-photo-identification.js';
import { DoseUnits1764900000000 } from './migrations/1764900000000-dose-units.js';
import { AdministrativeAreas1765000000000 } from './migrations/1765000000000-administrative-areas.js';
import { ToxicityFilePerMolecule1765100000000 } from './migrations/1765100000000-toxicity-file-per-molecule.js';

export function databaseOptions(url: string, ssl: boolean): DataSourceOptions {
  return {
    type: 'postgres', url, ssl: ssl ? { rejectUnauthorized: true } : false,
    entities: DATABASE_ENTITIES, migrations: [InitialSchema1761540000000, OfflineSync1761543600000, IdentityProfiles1761811200000, Jalon4Science1761814800000, Jalon4SpeciesConstraints1761818400000, ScientificCatalog1761825600000, ExtensibleScientificCatalog1761832800000, ScientificEnrichment1762100000000, AdverseManifestations1763400000000, FieldSheet1763600000000, Localities1763700000000, TermNormalization1763800000000, LiteratureTerms1763900000000, Phytochemistry1764000000000, Toxicity1764100000000, SpeciesValidation1764200000000, SpeciesReports1764300000000, ReferenceCheck1764400000000, AiDocumentary1764500000000, AiSynthesis1764600000000, AiQuota1764700000000, PhotoIdentification1764800000000, DoseUnits1764900000000, AdministrativeAreas1765000000000, ToxicityFilePerMolecule1765100000000],
    synchronize: false, migrationsRun: false, logging: false,
  };
}
