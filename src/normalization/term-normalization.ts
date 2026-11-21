// Normalisation assistée des termes rapportés — J6.1 (ADR-0024).
// Copie alignée sur ethnovigil_frontend/src/app/core/normalization/term-normalization.ts : toute modification doit être reportée
// des deux côtés. Le calcul est local et déterministe : aucun terme rapporté ne quitte l'application (ADR-0022).

export interface DictionaryTerm { id: string; label: string; bodySystem: string; synonyms: readonly string[]; active: boolean; reviewed: boolean }
export interface TermProposal { term: DictionaryTerm; score: number; reason: 'exact' | 'contains' | 'similar'; matched: string }

/** En dessous de ce score, aucune proposition n'est faite : mieux vaut aucune suggestion qu'une suggestion trompeuse. */
export const PROPOSAL_THRESHOLD = 0.75;

/** Forme de comparaison : minuscules, sans accents, apostrophes et ponctuation remplacées par des espaces. */
export function foldTerm(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Propositions classées pour un terme rapporté. Ordre de confiance : identique à un libellé ou synonyme, contient
 * l'expression entière, puis orthographe proche (distance d'édition). Seules les entrées actives sont proposées.
 */
export function proposeTerms(reportedTerm: string, dictionary: readonly DictionaryTerm[], limit = 3): TermProposal[] {
  const folded = foldTerm(reportedTerm);
  if (!folded) return [];
  const proposals: TermProposal[] = [];
  for (const term of dictionary) {
    if (!term.active) continue;
    let best: TermProposal | undefined;
    for (const phrase of [term.label, ...term.synonyms]) {
      const candidate = foldTerm(phrase);
      if (!candidate) continue;
      const match = compare(folded, candidate);
      if (match && (!best || match.score > best.score)) best = { term, score: match.score, reason: match.reason, matched: phrase };
    }
    if (best) proposals.push(best);
  }
  return proposals.sort((a, b) => b.score - a.score || a.term.label.localeCompare(b.term.label, 'fr')).slice(0, limit);
}

/** Meilleure proposition si elle atteint le seuil, sinon `undefined`. */
export function bestProposal(reportedTerm: string, dictionary: readonly DictionaryTerm[]): TermProposal | undefined {
  const [first] = proposeTerms(reportedTerm, dictionary, 1);
  return first && first.score >= PROPOSAL_THRESHOLD ? first : undefined;
}

function compare(term: string, phrase: string): { score: number; reason: TermProposal['reason'] } | undefined {
  if (term === phrase) return { score: 1, reason: 'exact' };
  // Expression entière contenue dans le terme (« j'ai eu mal au ventre » contient « mal au ventre »).
  if (phrase.length >= 4 && ` ${term} `.includes(` ${phrase} `)) return { score: round(0.8 + 0.15 * (phrase.length / term.length)), reason: 'contains' };
  const longest = Math.max(term.length, phrase.length);
  if (longest > 160) return undefined;
  const similarity = 1 - levenshtein(term, phrase) / longest;
  return similarity >= 0.8 ? { score: round(similarity * 0.9), reason: 'similar' } : undefined;
}

/** Similarité d'orthographe entre deux textes déjà repliés (1 = identiques). */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest ? 1 - levenshtein(a, b) / longest : 1;
}

function round(value: number): number { return Math.round(value * 1000) / 1000; }

function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}
