import { describe, expect, it } from 'vitest';
import { returnedRow, returnedRows } from './returning.js';

/**
 * Les formes ci-dessous ont été relevées le 12 décembre 2026 contre PostgreSQL 18, par la même `DataSource.query`.
 * Ces tests figent la lecture ; si TypeORM changeait de forme, ils le diraient avant que quatre routes ne
 * recommencent à répondre 200 pour un identifiant inconnu.
 */
describe('lecture d’un résultat de requête', () => {
  it('lit les lignes d’un SELECT', () => {
    expect(returnedRows([{ id: 'a' }, { id: 'b' }])).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(returnedRow<{ id: string }>([{ id: 'a' }])?.id).toBe('a');
  });

  it('lit les lignes d’un INSERT … RETURNING, qui n’est pas une paire', () => {
    expect(returnedRow<{ id: string }>([{ id: 'a', status: 'draft' }])?.id).toBe('a');
  });

  it('lit la paire d’un UPDATE … RETURNING qui a touché une ligne', () => {
    expect(returnedRows([[{ id: 'a', status: 'accepted' }], 1])).toEqual([{ id: 'a', status: 'accepted' }]);
    expect(returnedRow<{ status: string }>([[{ id: 'a', status: 'accepted' }], 1])?.status).toBe('accepted');
  });

  it('rend null quand l’UPDATE n’a touché aucune ligne — le cas qui échouait', () => {
    expect(returnedRows([[], 0])).toEqual([]);
    expect(returnedRow([[], 0])).toBeNull();
  });

  it('rend null pour un SELECT vide', () => {
    expect(returnedRow([])).toBeNull();
  });

  it('ne prend pas deux lignes de SELECT pour une paire', () => {
    // Deux lignes dont la seconde porterait un nombre : la première reste un objet, donc ce n'est pas une paire.
    expect(returnedRows([{ id: 'a' }, { count: 2 }])).toEqual([{ id: 'a' }, { count: 2 }]);
  });

  it('résiste à un résultat qui n’est pas un tableau', () => {
    expect(returnedRows(undefined)).toEqual([]);
    expect(returnedRow(null)).toBeNull();
    expect(returnedRows({ affected: 1 })).toEqual([]);
  });
});
