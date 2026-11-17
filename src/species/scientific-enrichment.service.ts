import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { appEnvironment } from '../config/environment.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type {
  ListScientificEnrichmentResultsDto,
  PreviewScientificEnrichmentDto,
  StartScientificEnrichmentDto,
} from './scientific-enrichment.dto.js';
import { ScientificEnrichmentRepository } from './scientific-enrichment.repository.js';
import { ScientificProvidersService } from './scientific-providers.service.js';
import type { JsonRecord } from './connectors/scientific-connector.js';

const SUPPORTED_PROVIDERS = ['gbif', 'inaturalist', 'europe_pmc', 'pubmed', 'crossref'] as const;

@Injectable()
export class ScientificEnrichmentService implements OnApplicationBootstrap {
  private readonly active = new Set<string>();

  constructor(
    private readonly repo: ScientificEnrichmentRepository,
    private readonly providers: ScientificProvidersService,
  ) {}

  async onApplicationBootstrap() {
    for (const job of await this.repo.recoverableJobs()) this.schedule(job.id);
  }

  async dashboard() { return this.repo.dashboard(); }
  async jobs() { return this.repo.listJobs(); }
  async results(query: ListScientificEnrichmentResultsDto) { return this.repo.results(query); }

  async preview(input: PreviewScientificEnrichmentDto) {
    const speciesIds = this.validateSpeciesIds(input.speciesIds);
    const providers = this.validateProviders(input.providers);
    const species = await this.repo.speciesPreview(speciesIds);
    if (species.length !== speciesIds.length) throw new NotFoundException('One or more species were not found');
    return {
      species,
      total: species.length,
      providers,
      estimatedRequests: species.length * providers.length,
      requiresHumanReview: true,
      unchangedResources: ['reference_images', 'observations', 'documentary_assertions'],
      notices: [
        'Les résultats restent des propositions tant qu’un relecteur ne les accepte pas.',
        'Les images existantes ne sont ni téléchargées de nouveau ni supprimées.',
        'Aucune propriété ethnobotanique ou toxicologique n’est inférée automatiquement.',
      ],
    };
  }

  async start(input: StartScientificEnrichmentDto, user: AuthenticatedUser) {
    const preview = await this.preview(input);
    const created = await this.repo.createJob(input.speciesIds, preview.providers, input.idempotencyKey, user.id);
    if (!created.reused) this.schedule(created.id);
    return { ...created, total: preview.total, providers: preview.providers };
  }

  async pause(id: string) {
    const result = await this.repo.pause(id);
    if (!result) throw new BadRequestException('Enrichment job is not running or queued');
    return result;
  }

  async resume(id: string) {
    const result = await this.repo.queue(id);
    if (!result) throw new BadRequestException('Enrichment job cannot be resumed');
    this.schedule(id);
    return result;
  }

  async cancel(id: string) {
    const result = await this.repo.cancel(id);
    if (!result) throw new BadRequestException('Enrichment job cannot be cancelled');
    return result;
  }

  async retryErrors(id: string, user: AuthenticatedUser) {
    const job = await this.repo.getJob(id);
    if (!job) throw new NotFoundException();
    const speciesIds = await this.repo.failedSpecies(id);
    if (!speciesIds.length) throw new BadRequestException('No failed species to retry');
    const created = await this.repo.createJob(speciesIds, job.providers, `retry:${id}:${Date.now()}`, user.id);
    if (!created.reused) this.schedule(created.id);
    return { ...created, total: speciesIds.length };
  }

  async review(resultId: string, decision: 'accepted' | 'rejected', note: string, user: AuthenticatedUser) {
    try { return await this.repo.review(resultId, decision, note, user); }
    catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'not_found' || message === 'species_not_found') throw new NotFoundException();
      if (message === 'stale_proposal') throw new ConflictException('Species changed after proposal creation');
      throw new BadRequestException(message === 'already_reviewed' ? 'Proposal was already reviewed' : 'Scientific review failed');
    }
  }

  private validateSpeciesIds(raw: string[]) {
    const ids = [...new Set(raw)];
    if (ids.length > appEnvironment().scientificEnrichmentBatchMax)
      throw new BadRequestException(`A batch cannot exceed ${appEnvironment().scientificEnrichmentBatchMax} species`);
    return ids;
  }

  private validateProviders(raw?: string[]) {
    const configured = new Set(appEnvironment().scientificProviders);
    const requested = [...new Set(raw?.length ? raw : SUPPORTED_PROVIDERS.filter((provider) => configured.has(provider)))];
    if (!requested.includes('gbif')) requested.unshift('gbif');
    if (requested.some((provider) => !SUPPORTED_PROVIDERS.includes(provider as typeof SUPPORTED_PROVIDERS[number]) || !configured.has(provider)))
      throw new BadRequestException('A requested scientific provider is disabled');
    return requested;
  }

  private schedule(jobId: string) {
    if (this.active.has(jobId)) return;
    this.active.add(jobId);
    setImmediate(() => void this.process(jobId).finally(() => this.active.delete(jobId)));
  }

  private async process(jobId: string) {
    const initial = await this.repo.getJob(jobId);
    if (!initial || !['queued', 'running'].includes(initial.status)) return;
    await this.repo.markRunning(jobId);
    let processed = initial.processed_count;
    let errors = initial.error_count;
    const start = Math.max(0, Number(initial.checkpoint?.nextIndex ?? 0));
    for (let index = start; index < initial.species_ids.length; index++) {
      const currentJob = await this.repo.getJob(jobId);
      if (!currentJob || ['paused', 'cancelled'].includes(currentJob.status)) return;
      const speciesId = initial.species_ids[index];
      try {
        const species = await this.repo.species(speciesId);
        if (!species) throw new Error('species_not_found');
        const candidate = await this.providers.enrichmentCandidate(String(species['scientific_name']), initial.providers);
        await this.repo.saveResult(jobId, speciesId, buildEnrichmentProposal(species, candidate));
        processed++;
      } catch (error) {
        errors++;
        const errorCode = safeErrorCode(error);
        await this.repo.saveResult(jobId, speciesId, {
          status: 'error', current: {}, proposed: {}, sources: [], unavailable: [], errorCode,
          safeMessage: errorCode === 'species_not_found' ? 'Species no longer exists' : 'Scientific provider unavailable',
        });
      }
      await this.repo.checkpoint(jobId, index + 1, processed, errors);
      if (index + 1 < initial.species_ids.length) await delay(appEnvironment().scientificRequestDelayMs);
    }
    await this.repo.finish(jobId, processed, errors);
  }
}

export function buildEnrichmentProposal(species: Record<string, unknown>, candidate: JsonRecord) {
  const gbif = record(candidate['gbif']);
  const inaturalist = record(record(candidate['enrichments'])['inaturalist']);
  const ambiguous = Boolean(candidate['ambiguous']);
  const current = {
    version: Number(species['version']),
    scientificName: String(species['scientific_name'] ?? ''),
    genus: String(species['genus'] ?? ''),
    family: String(species['family'] ?? ''),
    taxonomicAuthor: String(species['taxonomic_author'] ?? ''),
    rank: String(species['taxon_rank'] ?? ''),
    status: String(species['taxonomic_status'] ?? ''),
  };
  const canonicalName = String(gbif['canonicalName'] ?? current.scientificName).trim();
  const scientificName = String(gbif['scientificName'] ?? canonicalName).trim();
  const taxonomy = {
    scientificName: canonicalName,
    genus: String(gbif['genus'] ?? current.genus),
    family: String(gbif['family'] ?? current.family),
    taxonomicAuthor: extractAuthorship(scientificName, canonicalName) || current.taxonomicAuthor,
    rank: String(gbif['rank'] ?? (current.rank || 'species')).toLowerCase(),
    status: String(gbif['status'] ?? (current.status || 'unchecked')).toLowerCase(),
    externalId: String(gbif['usageKey'] ?? ''),
    sourceUrl: String(gbif['sourceUrl'] ?? ''),
    confidence: Number(gbif['confidence'] ?? 0),
    matchType: String(gbif['matchType'] ?? ''),
    ambiguous,
  };
  const differences = ['scientificName', 'genus', 'family', 'taxonomicAuthor', 'rank', 'status']
    .filter((field) => normalized(current[field as keyof typeof current]) !== normalized(taxonomy[field as keyof typeof taxonomy]))
    .map((field) => ({ field, current: current[field as keyof typeof current], proposed: taxonomy[field as keyof typeof taxonomy] }));
  const externalIdentifiers: JsonRecord[] = [];
  if (taxonomy.externalId) externalIdentifiers.push({ provider: 'gbif', externalId: taxonomy.externalId, canonicalUrl: taxonomy.sourceUrl });
  if (inaturalist['matched'] && inaturalist['externalId']) externalIdentifiers.push({ provider: 'inaturalist', externalId: String(inaturalist['externalId']), canonicalUrl: String(inaturalist['sourceUrl'] ?? '') });
  const literature = arrayRecords(candidate['literature']);
  const synonyms = arrayRecords(candidate['synonyms']);
  const retrievedAt = String(candidate['retrievedAt'] ?? gbif['accessedAt'] ?? new Date().toISOString());
  const sources = [
    { provider: 'gbif', retrievedAt, found: Boolean(gbif['usageKey']), sourceUrl: taxonomy.sourceUrl },
    { provider: 'inaturalist', retrievedAt, found: Boolean(inaturalist['matched']), sourceUrl: String(inaturalist['sourceUrl'] ?? '') },
    ...['europe_pmc', 'pubmed', 'crossref'].map((provider) => ({ provider, retrievedAt, found: literature.filter((row) => row['provider'] === provider).length })),
  ];
  const hasProposal = differences.length > 0 || synonyms.length > 0 || literature.length > 0 || externalIdentifiers.length > 0;
  return {
    status: ambiguous ? 'conflict' : hasProposal ? 'review_pending' : 'no_change',
    current,
    proposed: { taxonomy, externalIdentifiers, synonyms, literature, differences },
    sources,
    unavailable: ['description_morphologique', 'habitat_detaille', 'noms_vernaculaires_valides', 'usages_ethnobotaniques', 'pharmacovigilance'],
  };
}

function record(value: unknown): JsonRecord { return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}; }
function arrayRecords(value: unknown): JsonRecord[] { return Array.isArray(value) ? value.filter((item): item is JsonRecord => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : []; }
function normalized(value: unknown) { return String(value ?? '').trim().toLocaleLowerCase(); }
function extractAuthorship(scientificName: string, canonicalName: string) { return scientificName.startsWith(canonicalName) ? scientificName.slice(canonicalName.length).trim() : ''; }
function delay(ms: number) { return ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve(); }
function safeErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message === 'species_not_found') return message;
  return /^provider_(\d{3}|unavailable)$/.test(message) ? message : 'provider_error';
}
