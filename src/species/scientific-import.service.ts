import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ScientificCatalogRepository } from './scientific-catalog.repository.js';
import { ScientificProvidersService } from './scientific-providers.service.js';
@Injectable()
export class ScientificImportService {
  constructor(
    private readonly repo: ScientificCatalogRepository,
    private readonly providers: ScientificProvidersService,
  ) {}
  async start(rawNames: string[], user: AuthenticatedUser) {
    const names = [...new Set(rawNames.map((x) => x.trim()).filter(Boolean))];
    if (!names.length || names.some((x) => x.length > 240))
      throw new BadRequestException('Invalid scientific names');
    const created = await this.repo.createImport(names, user.id);
    if (created.reused) return created;
    let processed = 0,
      errors = 0;
    for (const name of names) {
      try {
        const payload = await this.providers.candidate(name);
        await this.repo.addItem(
          created.importId,
          name,
          payload,
          payload['ambiguous'] ? 'ambiguous' : 'pending',
        );
        processed++;
      } catch (error) {
        errors++;
        await this.repo.addItem(
          created.importId,
          name,
          { requestedName: name },
          'error',
          error instanceof Error
            ? error.message.slice(0, 80)
            : 'provider_error',
        );
      }
    }
    await this.repo.finish(created.importId, processed, errors);
    return { ...created, processed, errors };
  }
  list() {
    return this.repo.listImports();
  }
  items(importId?: string) {
    return this.repo.items(importId);
  }
  async review(
    id: string,
    decision: 'accepted' | 'rejected',
    note: string,
    user: AuthenticatedUser,
  ) {
    try {
      return await this.repo.review(id, decision, note, user);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'not_found') throw new NotFoundException();
      throw new BadRequestException(message || 'Review failed');
    }
  }
}
