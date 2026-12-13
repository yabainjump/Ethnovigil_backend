/**
 * ADR-0035 (J11), points 3, 4, 5 et 9 : ce qu'on demande au modèle, et ce qu'on accepte de sa réponse.
 *
 * Ce fichier est le seul endroit où le texte envoyé avec l'image est construit. La liste blanche de l'ADR-0034 y
 * est tenue dans sa forme la plus stricte : **rien** du terrain n'accompagne les pixels — pas le nom local relevé,
 * pas l'enquête, pas l'observation, pas le répondant, pas la localité, pas la date, pas l'enquêteur, pas même le
 * pays. Le modèle reçoit une image et cette consigne, et rien d'autre.
 *
 * Deux garanties sont tenues par le code et non par la consigne, parce qu'une consigne se contourne :
 * `parsePhotoAnswer` borne le nombre de candidats et **écarte** tout candidat qui chiffre une confiance. Un modèle
 * qui écrirait « 87 % » produirait un nombre inventé : il n'a aucune calibration sur cette flore.
 */

/** Point 4 : le niveau s'exprime en mots, dans une liste fermée, et « photo insuffisante » est une réponse valable. */
export const PHOTO_LEVELS = ['hypothese_a_verifier', 'plusieurs_genres_possibles', 'photo_insuffisante'] as const;
export type PhotoLevel = (typeof PHOTO_LEVELS)[number];

export const PHOTO_LEVEL_LABELS: Record<PhotoLevel, string> = {
  hypothese_a_verifier: 'Hypothèse à vérifier',
  plusieurs_genres_possibles: 'Plusieurs genres possibles',
  photo_insuffisante: 'Photo insuffisante',
};

/** Point 3 : au plus cinq candidats. Un seul nom se lirait comme une réponse ; une liste se lit comme une piste. */
export const MAX_CANDIDATES = 5;
const MAX_NAME = 160;
const MAX_TEXT = 600;

export interface PhotoCandidate {
  /** Le nom scientifique proposé, tel que le modèle l'écrit. Jamais recopié automatiquement ailleurs (point 2). */
  readonly name: string;
  /** Ce qui, sur la photo, soutient l'hypothèse. */
  readonly supports: string;
  /** Ce qui la contredit ou manque pour trancher. Vide est permis : tout ne contredit pas. */
  readonly contradicts: string;
}

export interface PhotoAnswer {
  readonly level: PhotoLevel;
  readonly note: string;
  readonly candidates: readonly PhotoCandidate[];
  /** Combien de candidats le serveur a écartés, et pourquoi, pour que l'écran puisse le dire. */
  readonly discarded: number;
}

export const PHOTO_SYSTEM_PROMPT = [
  'Tu regardes la photographie d’une plante, prise sur le terrain en Afrique centrale.',
  '',
  'Ce que tu dois faire :',
  '- proposer au plus cinq hypothèses d’identification botanique, de la plus plausible à la moins plausible ;',
  '- pour chacune, dire ce que l’on voit sur la photo qui soutient l’hypothèse, puis ce qui la contredit ou ce qui',
  '  manque pour trancher ;',
  '- si la photo ne permet pas d’identifier la plante, le dire : c’est une réponse juste, et de loin préférable à',
  '  un nom avancé sans appui.',
  '',
  'Ce que tu ne dois jamais faire :',
  '- donner un pourcentage, une probabilité ou un score de confiance : tu n’as aucune calibration sur cette flore,',
  '  et un chiffre serait inventé ;',
  '- présenter une hypothèse comme une identification établie ;',
  '- décrire les personnes, les lieux, les habitations ou les objets qui apparaîtraient sur la photo : ils ne te',
  '  sont pas demandés et ne doivent pas figurer dans ta réponse ;',
  '- inventer un nom qui ressemble à un nom botanique sans correspondre à un taxon que tu connais.',
  '',
  'Le niveau de ta réponse est l’un de ces trois mots exactement :',
  '- hypothese_a_verifier : une ou plusieurs pistes nettes, à confirmer par une clé botanique ou un herbier ;',
  '- plusieurs_genres_possibles : la photo oriente vers plusieurs genres sans permettre de choisir ;',
  '- photo_insuffisante : la photo ne montre pas assez pour proposer quoi que ce soit.',
  '',
  'Réponds uniquement par un objet JSON, sans texte autour :',
  '{"level":"hypothese_a_verifier","note":"une phrase","candidates":[{"name":"Genre espece",',
  '"supports":"ce que montre la photo","contradicts":"ce qui manque pour trancher"}]}',
  '',
  'Avec level = photo_insuffisante, rends une liste de candidats vide.',
].join('\n');

/**
 * Le message qui accompagne l'image. Il est fixe, et il doit le rester : c'est ici que des données de terrain
 * entreraient si quelqu'un voulait « aider » le modèle avec le nom local ou le lieu de la récolte. Il n'y a rien à
 * interpoler, et `ai-whitelist.spec.ts` vérifie qu'aucune interpolation n'y apparaît.
 */
export const PHOTO_USER_PROMPT =
  'Voici la photographie. Réponds uniquement par l’objet JSON décrit, sans texte autour.';

/** Un chiffre de confiance, sous les formes qu'un modèle emploie. Ce qui en porte un est écarté, non corrigé. */
const CONFIDENCE = /(\d+(?:[.,]\d+)?\s*%)|((?:confiance|certitude|probabilit[ée]|fiabilit[ée]|score)\s*(?:de|:|=)?\s*\d)/i;

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

/**
 * Lit la réponse du modèle et n'en garde que ce que l'ADR autorise. Une réponse illisible n'est pas une erreur du
 * serveur : c'est une analyse sans résultat, et l'écran le dira.
 */
export function parsePhotoAnswer(raw: string): PhotoAnswer {
  let parsed: unknown;
  try {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    parsed = start >= 0 && end > start ? JSON.parse(raw.slice(start, end + 1)) : null;
  } catch {
    parsed = null;
  }
  const body = (parsed ?? {}) as { level?: unknown; note?: unknown; candidates?: unknown };

  const level: PhotoLevel = PHOTO_LEVELS.includes(body.level as PhotoLevel)
    ? (body.level as PhotoLevel)
    : 'photo_insuffisante';
  const note = text(body.note, MAX_TEXT);

  // Une photo déclarée insuffisante ne propose rien, même si le modèle a rempli la liste malgré la consigne.
  if (level === 'photo_insuffisante') {
    const proposed = Array.isArray(body.candidates) ? body.candidates.length : 0;
    return { level, note, candidates: [], discarded: proposed };
  }

  const rows = Array.isArray(body.candidates) ? body.candidates : [];
  const candidates: PhotoCandidate[] = [];
  let discarded = 0;
  const seen = new Set<string>();

  for (const row of rows) {
    const item = (row ?? {}) as { name?: unknown; supports?: unknown; contradicts?: unknown };
    const name = text(item.name, MAX_NAME);
    const supports = text(item.supports, MAX_TEXT);
    const contradicts = text(item.contradicts, MAX_TEXT);

    // Un candidat sans nom, ou sans rien qui le soutienne, n'est pas une piste : c'est un nom jeté.
    if (!name || !supports) { discarded += 1; continue; }
    // Point 4 : un chiffre de confiance est écarté, pas effacé — on veut pouvoir compter ces cas.
    if (CONFIDENCE.test(name) || CONFIDENCE.test(supports) || CONFIDENCE.test(contradicts)) { discarded += 1; continue; }
    const key = name.toLocaleLowerCase('fr');
    if (seen.has(key)) { discarded += 1; continue; }
    if (candidates.length >= MAX_CANDIDATES) { discarded += 1; continue; }

    seen.add(key);
    candidates.push({ name, supports, contradicts });
  }

  // Plus aucun candidat retenu : la réponse ne vaut pas mieux qu'une photo insuffisante, et doit se lire ainsi.
  if (candidates.length === 0) return { level: 'photo_insuffisante', note, candidates: [], discarded };
  return { level, note, candidates, discarded };
}

/**
 * L'avertissement du point 9, qui accompagne toute réponse et ne se referme pas. Il vit ici, à côté de ce qui
 * produit la réponse, pour qu'on ne puisse pas afficher l'une sans l'autre.
 */
export const PHOTO_WARNING = [
  'Ce modèle n’est pas entraîné sur la flore camerounaise et n’a pas été mesuré sur elle.',
  'Sa proposition ne remplace ni une clé botanique, ni un herbier, ni l’avis d’un botaniste.',
].join(' ');
