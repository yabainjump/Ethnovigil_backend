import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { CheckReferencesDto, InsilicoSettingsDto, ManualMetaboliteDto, ReviewEvidenceDto, StartPhytochemistryDto } from './insilico.dto.js';
import { InsilicoRepository, type NewAnalysis, type QuotaSettings, type QuotaUsage, type SpeciesSummary } from './insilico.repository.js';
import { LOTUS_ATTRIBUTION } from './phytochemistry-read.js';

const REVIEWERS = new Set(['reviewer', 'admin']);

/**
 * Le motif de refus d'une demande, ou `null` si elle passe. `noun` nomme ce qui est compté : la couche IA de J10
 * réutilise ce mécanisme (point 9 de l'ADR-0034) et ne parle pas d'« analyses », mais de demandes d'aide
 * documentaire. Le défaut garde le libellé de J7 inchangé.
 */
export function quotaError(usage: QuotaUsage, settings: QuotaSettings, noun = 'analyse(s)'): string | null {
  // `noun` porte son propre pluriel : un nom de plusieurs mots ne supporte pas un « (s) » collé à la fin.
  if (usage.active >= settings.maxActivePerUser) return `Limite de ${settings.maxActivePerUser} ${noun} simultanée(s) atteinte.`;
  if (usage.daily >= settings.maxDailyPerUser) return `Limite de ${settings.maxDailyPerUser} ${noun} par 24 heures atteinte.`;
  return null;
}

/** Ramène un DOI saisi (URL doi.org, préfixe doi:) à sa forme canonique en minuscules. */
export function normalizeDoi(value: string): string {
  return value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/i, '').trim().toLowerCase();
}

/**
 * Analyses phytochimiques (J7, ADR-0026). Tout utilisateur connecté peut lancer une analyse sur une espèce validée,
 * dans la limite de ses quotas ; les relations trouvées restent « à valider » jusqu'à la décision d'un réviseur.
 */
@Injectable()
export class InsilicoService {
  constructor(private readonly repository: InsilicoRepository) {}

  async overview(speciesId: string, user: AuthenticatedUser) {
    const species = await this.visibleSpecies(speciesId, user);
    const reviewer = REVIEWERS.has(user.role);
    const [analyses, counts, molecules, release, settings, usage] = await Promise.all([
      this.repository.analyses(speciesId), this.repository.evidenceCounts(speciesId),
      this.repository.phytochemistry([speciesId], reviewer ? ['accepted', 'pending'] : ['accepted']),
      this.repository.lotusRelease(), this.repository.settings(), this.repository.usage(user.id),
    ]);
    const all = molecules.get(speciesId) ?? [];
    return {
      species, counts, lotus: release ? { ...release, attribution: LOTUS_ATTRIBUTION } : null,
      quota: { ...settings, ...usage },
      canLaunch: species.validationStatus === 'validated', canReview: reviewer,
      analyses: analyses.map((analysis) => ({ ...analysis, mine: analysis.requestedBy === user.id,
        canCancel: (analysis.requestedBy === user.id || user.role === 'admin') && (analysis.status === 'pending' || analysis.status === 'running') })),
      accepted: all.map((molecule) => ({ ...molecule, evidence: molecule.evidence.filter((item) => item.reviewStatus === 'accepted') }))
        .filter((molecule) => molecule.evidence.length),
      pending: reviewer ? all.map((molecule) => ({ ...molecule, evidence: molecule.evidence.filter((item) => item.reviewStatus === 'pending') }))
        .filter((molecule) => molecule.evidence.length) : [],
    };
  }

  startPhytochemistry(input: StartPhytochemistryDto, user: AuthenticatedUser) {
    return this.enqueue({ kind: 'phytochemistry', speciesId: input.speciesId, requestedBy: user.id,
      parameters: { useGbifSynonyms: input.useGbifSynonyms ?? true } });
  }

  manualMetabolite(input: ManualMetaboliteDto, user: AuthenticatedUser) {
    const text = (value: string | undefined) => (value ?? '').trim();
    return this.enqueue({ kind: 'manual_metabolite', speciesId: input.speciesId, requestedBy: user.id, parameters: {
      pubchemCid: input.pubchemCid, referenceDoi: normalizeDoi(input.referenceDoi), evidenceLevel: input.evidenceLevel,
      plantPart: text(input.plantPart), extractType: text(input.extractType), method: text(input.method), note: text(input.note),
    } });
  }

  /**
   * Vérifie auprès de doi.org les références que personne n'a encore contrôlées (ADR-0033). Réservé aux réviseurs
   * et à l'administrateur : c'est un acte de revue, et il sort sur le réseau.
   */
  checkReferences(input: CheckReferencesDto, user: AuthenticatedUser) {
    return this.enqueue({ kind: 'reference_check', speciesId: input.speciesId, requestedBy: user.id, parameters: {} });
  }

  async cancel(id: string, user: AuthenticatedUser) {
    const analysis = await this.repository.analysis(id);
    if (!analysis) throw new NotFoundException();
    if (analysis.requestedBy !== user.id && user.role !== 'admin') throw new ForbiddenException('Only the requester or an administrator can cancel');
    const status = await this.repository.cancel(id, user.id);
    if (!status) throw new ConflictException('Analysis is no longer running');
    return { id, status, cancelRequested: true };
  }

  review(input: ReviewEvidenceDto, user: AuthenticatedUser) {
    return this.repository.review([...new Set(input.ids)], input.decision, (input.note ?? '').trim(), user.id);
  }

  settings() { return this.repository.settings(); }
  updateSettings(input: InsilicoSettingsDto, user: AuthenticatedUser) { return this.repository.updateSettings(input, user.id); }

  private async visibleSpecies(id: string, user: AuthenticatedUser): Promise<SpeciesSummary> {
    const species = await this.repository.species(id);
    if (!species || (user.role === 'collector' && species.validationStatus !== 'validated')) throw new NotFoundException();
    return species;
  }

  private async enqueue(input: NewAnalysis) {
    try {
      return await this.repository.transaction(async (manager) => {
        const species = await this.repository.species(input.speciesId, manager);
        if (!species) throw new NotFoundException();
        if (species.validationStatus !== 'validated') throw new BadRequestException('Species must be validated in the catalogue before an analysis');
        await this.repository.lockUser(manager, input.requestedBy);
        const message = quotaError(await this.repository.usage(input.requestedBy, manager), await this.repository.settings(manager));
        if (message) throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
        const id = await this.repository.insertAnalysis(manager, input);
        return { id, status: 'pending' as const };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('An analysis is already queued or running for this species');
      throw error;
    }
  }
}
