import { describe, expect, it } from 'vitest';
import { splitDisplayName } from './display-name.js';

describe('splitDisplayName', () => {
  it('sépare un prénom et un nom', () => {
    expect(splitDisplayName('Hussein Menkam')).toEqual({ givenName: 'Hussein', familyName: 'Menkam' });
  });

  it('garde les prénoms composés du côté du prénom', () => {
    expect(splitDisplayName('Marie Claire Ngo Bassong')).toEqual({
      givenName: 'Marie Claire Ngo',
      familyName: 'Bassong',
    });
  });

  it('laisse le nom de famille vide plutôt que d’en inventer un', () => {
    expect(splitDisplayName('Administrateur')).toEqual({ givenName: 'Administrateur', familyName: '' });
  });

  it('absorbe les espaces superflus', () => {
    expect(splitDisplayName('  Awa   Diop  ')).toEqual({ givenName: 'Awa', familyName: 'Diop' });
  });

  it('ne renvoie rien pour un nom vide', () => {
    expect(splitDisplayName('   ')).toEqual({ givenName: '', familyName: '' });
  });

  it('respecte la longueur des colonnes', () => {
    const long = `${'a'.repeat(120)} ${'b'.repeat(120)}`;
    const { givenName, familyName } = splitDisplayName(long);
    expect(givenName).toHaveLength(80);
    expect(familyName).toHaveLength(80);
  });
});
