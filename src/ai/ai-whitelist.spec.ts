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
    .replace(/FOR UPDATE SKIP LOCKED/g, ' ');

const service = read('ai-extraction.service.ts');
const prompt = read('ai-extraction.prompt.ts');
const provider = read('ai-provider.ts');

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
