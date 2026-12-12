import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Garde-fou du point 3 de l'ADR-0034 : rien de ce que le terrain produit ne sort vers un fournisseur d'IA.
 *
 * La garantie repose sur deux choses, vérifiées ici sans base ni réseau : le service ne lit que des tables
 * scientifiques publiques, et le texte envoyé est construit à partir du seul type `ExtractionInput`, qui ne décrit
 * aucune donnée de terrain. Ce test relit les sources ; il échouera le jour où une requête d'enquête y entrera.
 */
const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    // `FOR UPDATE SKIP LOCKED` est un verrou, pas une table : il ne doit pas passer pour l'un des deux.
    .replace(/FOR UPDATE SKIP LOCKED/g, ' ')
    // Idem pour `ON CONFLICT … DO UPDATE SET` : le mot qui suit `UPDATE` y est une colonne, pas une table.
    .replace(/DO UPDATE SET/g, ' ');

const service = read('ai-extraction.service.ts');
const prompt = read('ai-extraction.prompt.ts');
const provider = read('ai-provider.ts');
// Second livrable de J10 : la synthèse est un second chemin vers le fournisseur. Sans ces lectures, la garantie du
// point 3 ne couvrirait que l'extraction, et la synthèse pourrait envoyer n'importe quoi sans qu'un test le dise.
const synthesisService = read('ai-synthesis.service.ts');
const synthesisPrompt = read('ai-synthesis.prompt.ts');
const synthesisReview = read('ai-synthesis-review.service.ts');
// Le quota (point 9) lit la table de réglages de J7 et compte les demandes : encore du SQL, donc encore sous
// surveillance. Un fichier de la couche IA qui contient du SQL et n'est pas relu ici est un trou dans le point 3.
const quota = read('ai-quota.service.ts');

/** Tables que la couche IA ne doit jamais lire, directement ou par jointure. */
const FORBIDDEN_TABLES = [
  'surveys', 'observations', 'adverse_events', 'uses', 'locations', 'botanical_photos',
  'users', 'user_profiles', 'sync_operations', 'sync_changes', 'normalized_terms',
];

/** Les seules tables que l'extraction a le droit de lire. */
const ALLOWED_TABLES = [
  'botanical_species', 'species_synonyms', 'scientific_sources', 'documentary_assertions',
  'assertion_sources', 'ai_extractions', 'ai_extraction_assertions', 'audit_events',
];

/** Les seules tables que le quota a le droit de lire : des réglages et ses propres files. */
const ALLOWED_QUOTA_TABLES = ['insilico_settings', 'ai_extractions', 'ai_syntheses', 'audit_events'];

/** Les seules tables que la synthèse a le droit de lire : celles de l'amendement du point 3. */
const ALLOWED_SYNTHESIS_TABLES = [
  'botanical_species', 'species_synonyms', 'documentary_assertions', 'assertion_sources', 'scientific_sources',
  'species_metabolite_evidence', 'metabolites', 'ai_syntheses', 'audit_events', 'users',
];

describe('liste blanche de la couche IA documentaire', () => {
  it('ne lit aucune table de terrain', () => {
    for (const table of FORBIDDEN_TABLES) {
      expect(service, `la couche IA ne doit pas interroger ${table}`)
        .not.toMatch(new RegExp(`(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, 'i'));
    }
  });

  it('ne nomme que des tables autorisées', () => {
    for (const match of service.matchAll(/(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)/gi)) {
      expect(ALLOWED_TABLES, `table inattendue dans la couche IA : ${match[1]}`).toContain(match[1]);
    }
  });

  it("n'écrit jamais une affirmation comme vérifiée", () => {
    expect(service).not.toMatch(/verification_status\s*=\s*'accepted'/i);
    expect(service).not.toMatch(/reviewed_by/i);
  });

  it('ne lit, pour une synthèse, aucune table de terrain', () => {
    for (const table of FORBIDDEN_TABLES) {
      // `users` est la seule exception, et seulement comme clé étrangère de l'auteur de la demande : la synthèse
      // n'en lit aucun champ. Le test de la liste autorisée ci-dessous le borne.
      if (table === 'users') continue;
      expect(synthesisService, `la synthèse ne doit pas interroger ${table}`)
        .not.toMatch(new RegExp(`(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, 'i'));
      expect(synthesisReview, `la revue de synthèse ne doit pas interroger ${table}`)
        .not.toMatch(new RegExp(`(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, 'i'));
    }
  });

  it('ne nomme, pour une synthèse, que des tables autorisées', () => {
    for (const source of [synthesisService, synthesisReview]) {
      for (const match of source.matchAll(/(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)/gi)) {
        expect(ALLOWED_SYNTHESIS_TABLES, `table inattendue dans la synthèse : ${match[1]}`).toContain(match[1]);
      }
    }
  });

  it('ne laisse pas la production de synthèse valider ce qu’elle produit', () => {
    // Point 10 de l'ADR : une sortie de modèle n'entre dans un rapport qu'après décision d'un réviseur. Le fichier
    // qui appelle le fournisseur n'a donc aucun chemin pour écrire cette décision.
    expect(synthesisService).not.toMatch(/reviewed_by/i);
    // Lire `review_status = 'accepted'` est légitime et nécessaire : la synthèse ne part que de sources et de
    // relations acceptées. C'est l'écrire qui ne l'est pas, et c'est donc ce que ce motif interdit.
    expect(synthesisService).not.toMatch(/SET[^;]*review_status/i);
    // Et elle ne touche jamais aux affirmations : elle les lit acceptées, rien de plus.
    expect(synthesisService).not.toMatch(/(INSERT\s+INTO|UPDATE)\s+documentary_assertions/i);
    expect(synthesisService).not.toMatch(/SET[^;]*verification_status/i);
  });

  it('ne laisse le quota lire que des réglages et ses propres files', () => {
    for (const table of FORBIDDEN_TABLES) {
      if (table === 'users') continue;
      expect(quota, `le quota ne doit pas interroger ${table}`)
        .not.toMatch(new RegExp(`(FROM|JOIN|INTO|UPDATE)\\s+${table}\\b`, 'i'));
    }
    for (const match of quota.matchAll(/(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)/gi)) {
      expect(ALLOWED_QUOTA_TABLES, `table inattendue dans le quota : ${match[1]}`).toContain(match[1]);
    }
    // Le quota compte et borne : il ne décide d'aucune revue et n'appelle aucun fournisseur.
    expect(quota).not.toMatch(/verification_status|review_status\s*=|provider\(\)|AnthropicProvider/);
  });

  it('ne construit le texte de synthèse que dans le fichier prévu pour cela', () => {
    expect(synthesisService).toContain('buildSynthesisPrompt');
    expect(synthesisService).not.toMatch(/system:\s*`/);
    expect(synthesisPrompt).not.toMatch(/SELECT|DataSource|query\(/);
    // Le fichier de revue ne parle à aucun fournisseur : il tranche, il n'appelle pas.
    expect(synthesisReview).not.toMatch(/provider\(\)|AnthropicProvider|OpenRouterProvider/);
  });

  it('ne construit le texte envoyé que dans le fichier prévu pour cela', () => {
    // Le service n'interpole aucune valeur dans un texte destiné au fournisseur : il appelle `buildUserPrompt`.
    expect(service).toContain('buildUserPrompt');
    expect(service).not.toMatch(/system:\s*`/);
    // Et le constructeur du texte n'a accès qu'au type d'entrée, jamais à la base.
    expect(prompt).not.toMatch(/SELECT|DataSource|query\(/);
  });

  it('ne laisse remonter aucun détail technique du fournisseur', () => {
    expect(provider).toContain('asProviderError');
    // Le message d'erreur rendu ne doit pas recopier la réponse distante.
    expect(provider).not.toMatch(/new AiProviderError\(\s*String\(/);
  });

  // Le 12 décembre 2026, poser une clé dans le `.env` de la machine a suffi à changer le comportement de la recette :
  // elle comptait sur l'absence de clé pour qu'aucun appel distant ne parte d'un test. Une recette ne doit jamais
  // pouvoir dépenser de l'argent parce qu'un fichier local a changé.
  it('interdit à la recette d’emprunter la clé de la machine', () => {
    const e2e = readFileSync(fileURLToPath(new URL('../../test/app.e2e-spec.ts', import.meta.url)), 'utf8');
    expect(e2e).toMatch(/ANTHROPIC_API_KEY:\s*''/);
    expect(e2e).toMatch(/OPENROUTER_API_KEY:\s*''/);
  });
});
