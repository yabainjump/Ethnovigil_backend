import { BadRequestException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ListScientificImportItemsDto, StartScientificImportDto } from './scientific-import.dto.js';
import { ScientificCatalogRepository } from './scientific-catalog.repository.js';
import { ScientificProvidersService } from './scientific-providers.service.js';

@Injectable()
export class ScientificImportService implements OnApplicationBootstrap {
  private readonly active = new Set<string>();
  constructor(private readonly repo: ScientificCatalogRepository, private readonly providers: ScientificProvidersService) {}

  async onApplicationBootstrap() {
    for (const job of await this.repo.recoverableImports()) this.schedule(job.id);
  }

  preview(input: StartScientificImportDto) {
    const names = normalizeNames(input.names);
    return {
      source: input.source ?? 'federated', total: input.names.length, unique: names.length,
      duplicates: input.names.length - names.length, mergeStrategy: input.mergeStrategy ?? 'review',
      estimatedMetadataBytes: names.length * 12_000,
      licenseChecks: ['Taxonomie et occurrences: provenance du fournisseur', 'Médias: licence individuelle obligatoire', 'Bibliographie: métadonnées uniquement'],
      requiresHumanReview: true,
    };
  }

  async start(input: StartScientificImportDto | string[], user: AuthenticatedUser) {
    const options: StartScientificImportDto = Array.isArray(input) ? { names: input } : input;
    const names = normalizeNames(options.names);
    if (!names.length || names.some((x) => x.length > 240)) throw new BadRequestException('Invalid scientific names');
    if (options.confirmLicenses !== true && !Array.isArray(input)) throw new BadRequestException('License review must be confirmed before import');
    const created = await this.repo.createImport(names, user.id, {
      source: options.source ?? 'federated', mergeStrategy: options.mergeStrategy ?? 'review', idempotencyKey: options.idempotencyKey,
    });
    if (!created.reused) this.schedule(created.importId);
    return { ...created, status: created.reused ? 'existing' : 'queued', total: names.length };
  }

  connectors() { return this.providers.statuses(); }
  list() { return this.repo.listImports(); }
  items(query: ListScientificImportItemsDto) { return this.repo.items(query); }

  async pause(id: string) {
    const result = await this.repo.pause(id);
    if (!result) throw new BadRequestException('Import is not running or queued');
    return result;
  }
  async resume(id: string) {
    const result = await this.repo.queue(id);
    if (!result) throw new BadRequestException('Import cannot be resumed');
    this.schedule(id);
    return result;
  }

  async review(id: string, decision: 'accepted' | 'rejected', note: string, user: AuthenticatedUser) {
    try { return await this.repo.review(id, decision, note, user); }
    catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'not_found') throw new NotFoundException();
      throw new BadRequestException(message || 'Review failed');
    }
  }

  async batchAccept(importId: string, note: string, user: AuthenticatedUser) {
    try { return await this.repo.batchAccept(importId, note, user); }
    catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'not_found') throw new NotFoundException();
      throw new BadRequestException(message || 'Batch review failed');
    }
  }

  private schedule(importId: string) {
    if (this.active.has(importId)) return;
    this.active.add(importId);
    setImmediate(() => void this.process(importId).finally(() => this.active.delete(importId)));
  }

  private async process(importId: string) {
    const initial = await this.repo.getImport(importId);
    if (!initial || !['queued', 'running'].includes(initial.status)) return;
    await this.repo.markRunning(importId);
    let processed = initial.processed_count, errors = initial.error_count;
    const start = Math.max(0, Number(initial.checkpoint?.nextIndex ?? 0));
    for (let index = start; index < initial.requested_names.length; index++) {
      const current = await this.repo.getImport(importId);
      if (!current || current.status === 'paused' || current.status === 'cancelled') return;
      const name = initial.requested_names[index];
      const existingStatus = await this.repo.existingItemStatus(importId, name);
      if (existingStatus) {
        if (existingStatus === 'error') errors++;
        else processed++;
        await this.repo.checkpoint(importId, index + 1, processed, errors);
        continue;
      }
      try {
        const payload = await this.providers.candidate(name);
        await this.repo.addItem(importId, name, payload, payload['ambiguous'] ? 'ambiguous' : 'pending');
        processed++;
      } catch (error) {
        errors++;
        const code = safeErrorCode(error);
        await this.repo.addItem(importId, name, { requestedName: name }, 'error', code);
        await this.repo.recordError(importId, initial.source, code, 'External provider unavailable or rejected the request', /^provider_(429|5)/.test(code));
      }
      await this.repo.checkpoint(importId, index + 1, processed, errors);
    }
    await this.repo.finish(importId, processed, errors);
  }
}

function normalizeNames(raw: string[]) {
  return [...new Set(raw.map((x) => x.trim()).filter(Boolean))];
}
function safeErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message : 'provider_error';
  return /^provider_(\d{3}|unavailable)$/.test(message) ? message : 'provider_error';
}
