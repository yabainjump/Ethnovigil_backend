import { describe, expect, it } from 'vitest';
import {
  MAX_CANDIDATES, PHOTO_LEVELS, PHOTO_SYSTEM_PROMPT, PHOTO_WARNING, parsePhotoAnswer,
} from './ai-photo.prompt.js';

/**
 * ADR-0035, points 3, 4 et 9. Ce que ces tests gardent : les garanties qui ne doivent pas dépendre de la bonne
 * volonté du modèle. Un prompt demande ; un test vérifie que le serveur impose.
 */

const candidat = (name: string, supports = 'feuilles composées, folioles dentées', contradicts = '') =>
  ({ name, supports, contradicts });
const reponse = (body: unknown) => JSON.stringify(body);

describe('lecture de ce qu’un modèle répond sur une photo', () => {
  it('retient les pistes, dans l’ordre rendu', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: 'Feuillage évocateur.',
      candidates: [candidat('Azadirachta indica'), candidat('Melia azedarach', 'port et folioles voisins', 'fruits absents de la photo')],
    }));
    expect(answer.level).toBe('hypothese_a_verifier');
    expect(answer.candidates.map((c) => c.name)).toEqual(['Azadirachta indica', 'Melia azedarach']);
    expect(answer.candidates[1].contradicts).toBe('fruits absents de la photo');
    expect(answer.discarded).toBe(0);
  });

  it('écarte tout candidat qui chiffre une confiance, au lieu de l’effacer', () => {
    // Point 4 : le modèle n'a aucune calibration sur cette flore, un pourcentage serait inventé.
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: '',
      candidates: [
        candidat('Azadirachta indica', 'folioles dentées, confiance 85 %'),
        candidat('Carica papaya', 'probabilité 0,7 au vu du limbe'),
        candidat('Moringa oleifera', 'folioles obovales, rachis grêle'),
      ],
    }));
    expect(answer.candidates.map((c) => c.name)).toEqual(['Moringa oleifera']);
    expect(answer.discarded).toBe(2);
  });

  it('écarte un pourcentage glissé dans le nom ou dans ce qui contredit', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: '',
      candidates: [
        candidat('Ficus sp. (70 %)'),
        candidat('Vernonia amygdalina', 'marge dentée', 'score 3 sur la nervation'),
        candidat('Ocimum gratissimum', 'feuilles opposées, odeur non vérifiable sur photo'),
      ],
    }));
    expect(answer.candidates.map((c) => c.name)).toEqual(['Ocimum gratissimum']);
    expect(answer.discarded).toBe(2);
  });

  it('ne garde jamais plus de cinq candidats', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'plusieurs_genres_possibles', note: '',
      candidates: Array.from({ length: 9 }, (_, i) => candidat(`Genre espece${i}`)),
    }));
    expect(answer.candidates).toHaveLength(MAX_CANDIDATES);
    expect(answer.discarded).toBe(4);
  });

  it('écarte un candidat sans nom, ou que rien ne soutient', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: '',
      candidates: [
        { name: '', supports: 'folioles dentées' },
        { name: 'Genre espece', supports: '' },
        candidat('Prunus africana'),
      ],
    }));
    expect(answer.candidates.map((c) => c.name)).toEqual(['Prunus africana']);
    expect(answer.discarded).toBe(2);
  });

  it('ne rend pas deux fois le même nom', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: '',
      candidates: [candidat('Azadirachta indica'), candidat('azadirachta INDICA', 'autre formulation')],
    }));
    expect(answer.candidates).toHaveLength(1);
    expect(answer.discarded).toBe(1);
  });

  it('une photo déclarée insuffisante ne propose rien, même si le modèle insiste', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'photo_insuffisante', note: 'Image floue, aucun organe net.',
      candidates: [candidat('Azadirachta indica')],
    }));
    expect(answer.candidates).toEqual([]);
    expect(answer.discarded).toBe(1);
    expect(answer.note).toContain('floue');
  });

  it('se lit comme une photo insuffisante quand plus rien n’est retenu', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: '',
      candidates: [candidat('Ficus sp.', 'confiance 90 %')],
    }));
    expect(answer.level).toBe('photo_insuffisante');
    expect(answer.candidates).toEqual([]);
  });

  it('traite une réponse illisible comme une absence de réponse, sans lever d’erreur', () => {
    for (const raw of ['', 'je ne peux pas répondre', '{ceci n’est pas du JSON', '{"level":"certain"}']) {
      const answer = parsePhotoAnswer(raw);
      expect(answer.level).toBe('photo_insuffisante');
      expect(answer.candidates).toEqual([]);
    }
  });

  it('accepte un objet JSON entouré de texte, comme les modèles en produisent', () => {
    const answer = parsePhotoAnswer(`Voici ma réponse :\n${reponse({
      level: 'hypothese_a_verifier', note: 'ok', candidates: [candidat('Garcinia kola')],
    })}\nJ’espère que cela aide.`);
    expect(answer.candidates.map((c) => c.name)).toEqual(['Garcinia kola']);
  });

  it('borne la longueur de ce qu’un modèle peut faire entrer dans la base', () => {
    const answer = parsePhotoAnswer(reponse({
      level: 'hypothese_a_verifier', note: 'n'.repeat(5000),
      candidates: [candidat('G'.repeat(400), 's'.repeat(5000), 'c'.repeat(5000))],
    }));
    expect(answer.note.length).toBeLessThanOrEqual(600);
    expect(answer.candidates[0].name.length).toBeLessThanOrEqual(160);
    expect(answer.candidates[0].supports.length).toBeLessThanOrEqual(600);
  });
});

describe('consigne envoyée avec la photo', () => {
  it('n’emporte rien du terrain avec les pixels', () => {
    // Liste blanche de l'ADR-0034, tenue ici dans sa forme la plus stricte : la consigne ne porte aucun champ.
    for (const interdit of ['{{', '${', 'nom local', 'enquête', 'observation', 'répondant', 'localité', 'collecteur']) {
      expect(PHOTO_SYSTEM_PROMPT.toLocaleLowerCase('fr')).not.toContain(interdit);
    }
  });

  it('interdit explicitement le chiffre de confiance que le code écarte', () => {
    expect(PHOTO_SYSTEM_PROMPT).toContain('pourcentage');
    expect(PHOTO_SYSTEM_PROMPT).toContain('cinq');
  });

  it('demande de ne pas décrire les personnes et les lieux', () => {
    expect(PHOTO_SYSTEM_PROMPT).toContain('personnes');
    expect(PHOTO_SYSTEM_PROMPT).toContain('habitations');
  });

  it('nomme les trois niveaux, et eux seuls', () => {
    for (const level of PHOTO_LEVELS) expect(PHOTO_SYSTEM_PROMPT).toContain(level);
  });

  it('porte l’avertissement du point 9, qui ne promet rien', () => {
    expect(PHOTO_WARNING).toContain('n’est pas entraîné sur la flore camerounaise');
    expect(PHOTO_WARNING).toContain('ne remplace ni une clé botanique');
    expect(PHOTO_WARNING).not.toMatch(/fiable|précis|exact/i);
  });
});
