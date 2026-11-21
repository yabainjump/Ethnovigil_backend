import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NormalizedTermEntity } from '../database/entities.js';
import { textKey } from '../statistics/field-statistics.js';
import type { ApplyNormalizationDto, CreateNormalizedTermDto, UpdateNormalizedTermDto } from './normalization.dto.js';
import { NormalizationRepository } from './normalization.repository.js';
import { bestProposal, type DictionaryTerm } from './term-normalization.js';

export type PublicTerm = DictionaryTerm;
export interface HarmonizationRow {
  termKey: string; label: string; manifestations: number; pending: number; refused: number;
  decisions: Array<{ normalizedTerm: string; count: number }>; proposal: { id: string; label: string; bodySystem: string; score: number } | null;
}

/** Dictionnaire des termes normalisés et harmonisation par un réviseur (ADR-0024). */
@Injectable()
export class NormalizationService {
  constructor(private readonly repository: NormalizationRepository) {}

  async listTerms(includeInactive: boolean): Promise<PublicTerm[]> { return (await this.repository.listTerms(includeInactive)).map(publicTerm); }

  async createTerm(input: CreateNormalizedTermDto, user: AuthenticatedUser): Promise<PublicTerm> {
    const entity = Object.assign(new NormalizedTermEntity(), { label: input.label.trim(), bodySystem: input.bodySystem, synonyms: cleanSynonyms(input.synonyms ?? []), active: true, reviewed: false });
    return publicTerm(await this.repository.saveTerm(entity, user.id, 'created'));
  }

  /** Un terme n'est jamais supprimé : désactivé, il n'est plus proposé, mais les décisions passées restent lisibles. */
  async updateTerm(id: string, input: UpdateNormalizedTermDto, user: AuthenticatedUser): Promise<PublicTerm> {
    const entity = await this.repository.findTerm(id);
    if (input.label !== undefined) entity.label = input.label.trim();
    if (input.bodySystem !== undefined) entity.bodySystem = input.bodySystem;
    if (input.synonyms !== undefined) entity.synonyms = cleanSynonyms(input.synonyms);
    if (input.active !== undefined) entity.active = input.active;
    if (input.reviewed !== undefined) entity.reviewed = input.reviewed;
    return publicTerm(await this.repository.saveTerm(entity, user.id, 'updated'));
  }

  /** Termes rapportés de l'étude, regroupés comme dans les statistiques, avec décisions actuelles et proposition du dictionnaire. */
  async harmonizationRows(): Promise<HarmonizationRow[]> {
    const dictionary = await this.listTerms(false);
    const groups = new Map<string, HarmonizationRow & { decisionMap: Map<string, number> }>();
    for (const event of await this.repository.studyEvents()) {
      const key = textKey(event.reportedTerm); if (!key) continue;
      const row = groups.get(key) ?? { termKey: key, label: event.reportedTerm.trim(), manifestations: 0, pending: 0, refused: 0, decisions: [], proposal: null, decisionMap: new Map<string, number>() };
      row.manifestations += 1;
      if (event.normalizationStatus === 'pending') row.pending += 1;
      else if (event.normalizationStatus === 'refused') row.refused += 1;
      else row.decisionMap.set(event.normalizedTerm, (row.decisionMap.get(event.normalizedTerm) ?? 0) + 1);
      groups.set(key, row);
    }
    return [...groups.values()].map(({ decisionMap, ...row }) => {
      const proposal = bestProposal(row.label, dictionary);
      return { ...row, decisions: [...decisionMap.entries()].map(([normalizedTerm, count]) => ({ normalizedTerm, count })).sort((a, b) => b.count - a.count),
        proposal: proposal ? { id: proposal.term.id, label: proposal.term.label, bodySystem: proposal.term.bodySystem, score: proposal.score } : null };
    }).sort((a, b) => b.pending - a.pending || b.manifestations - a.manifestations || a.label.localeCompare(b.label, 'fr'));
  }

  async apply(input: ApplyNormalizationDto, user: AuthenticatedUser): Promise<{ observations: number; manifestations: number }> {
    const dictionary = await this.listTerms(true);
    const chosen = input.normalizedTermId ? dictionary.find((term) => term.id === input.normalizedTermId) : undefined;
    if (input.normalizedTermId && (!chosen || !chosen.active)) throw new BadRequestException('unknown_normalized_term');
    const events = (await this.repository.studyEvents()).filter((event) => textKey(event.reportedTerm) === input.termKey);
    if (!events.length) throw new NotFoundException('No manifestation for this term');
    const proposal = bestProposal(events[0].reportedTerm, dictionary.filter((term) => term.active));
    return this.repository.applyDecision(events.map((event) => event.id), {
      proposedTerm: proposal?.term.label ?? '', normalizedTerm: chosen?.label ?? '', normalizedTermId: chosen?.id ?? null,
      normalizationStatus: !chosen ? 'refused' : proposal?.term.id === chosen.id ? 'accepted' : 'modified',
    }, user.id);
  }
}

function cleanSynonyms(values: string[]): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const value of values) { const clean = value.trim().replace(/\s+/g, ' '); const key = clean.toLocaleLowerCase('fr'); if (clean && !seen.has(key)) { seen.add(key); out.push(clean); } }
  return out.slice(0, 50);
}

function publicTerm(entity: NormalizedTermEntity): PublicTerm {
  return { id: entity.id, label: entity.label, bodySystem: entity.bodySystem, synonyms: entity.synonyms ?? [], active: entity.active, reviewed: entity.reviewed };
}
