import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Garde-fou de l'ADR-0032 : la console d'administration ne montre jamais de contenu de terrain. Le dépôt n'interroge
 * la base que par requêtes SQL écrites à la main : les vérifier ici, sans base, empêche qu'une colonne de contenu y
 * entre par inadvertance. Ce test lit le source plutôt que d'exécuter les requêtes, qui demanderaient PostgreSQL.
 */
const file = readFileSync(fileURLToPath(new URL('./tranquil.repository.ts', import.meta.url)), 'utf8');
/** Commentaires retirés : seul le code compte, et un mot français ne doit pas déclencher d'alerte. */
const source = file.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

/** Tables de terrain : seul leur effectif peut être lu. */
const FIELD_TABLES = ['surveys', 'observations', 'botanical_photos'];

/** Colonnes qui portent une parole, une fiche, une position ou un instantané de synchronisation. */
const FORBIDDEN_COLUMNS = [
  'local_snapshot', 'server_snapshot', 'latitude', 'longitude', 'accuracy',
  'respondent', 'transcript', 'vernacular_name', 'preparation', 'storage_path', 'payload',
];

describe('requêtes de la console', () => {
  it('ne lit des tables de terrain que leur effectif', () => {
    for (const table of FIELD_TABLES) {
      for (const match of source.matchAll(new RegExp(`FROM\\s+${table}\\b`, 'g'))) {
        const select = source.lastIndexOf('SELECT', match.index);
        expect(select, `aucun SELECT avant FROM ${table}`).toBeGreaterThan(-1);
        expect(source.slice(select, match.index).trim(), `FROM ${table} doit se limiter à un décompte`)
          .toMatch(/^SELECT\s+count\(\*\)/);
      }
    }
  });

  it('ne sélectionne aucune colonne de contenu', () => {
    for (const column of FORBIDDEN_COLUMNS) {
      expect(source, `${column} n'a rien à faire dans la console`).not.toMatch(new RegExp(`\\b${column}\\b`));
    }
  });

  it("ne lit des conflits et des envois refusés que leurs métadonnées", () => {
    // Le champ `response` d'un envoi porte la réponse complète du serveur : seuls son statut et son code en sortent.
    for (const match of source.matchAll(/response->>'([a-z]+)'/g)) {
      expect(['status', 'code']).toContain(match[1]);
    }
    expect(source).not.toMatch(/SELECT[^;]*\bo\.response\b(?!->>)/);
  });
});
