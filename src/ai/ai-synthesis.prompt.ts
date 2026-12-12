/**
 * J10, second livrable (ADR-0034, points 1, 10 et 14) : synthèse par plante.
 *
 * Tout ce qui part vers un fournisseur d'IA pour une synthèse passe par ce fichier, et rien d'autre.
 *
 * Point 3, amendé le 12 décembre 2026 : la synthèse lit les **affirmations documentaires déjà acceptées par un
 * réviseur** et les métabolites acceptés. Rien d'autre. Aucune donnée du terrain ne peut y entrer : le type
 * `SynthesisInput` ne la décrit pas, et `ai-whitelist.spec.ts` relit ce fichier et le service pour vérifier
 * qu'aucune table d'enquête n'y est lue — `normalized_terms` comprise, parce que le dictionnaire de normalisation
 * porte du vocabulaire relevé sur le terrain.
 *
 * Point 8 : une section qui ne cite pas un passage présent dans le texte envoyé est écartée ici même. Pour une
 * synthèse, le texte envoyé est fait des énoncés validés : une phrase de synthèse doit donc s'appuyer sur un
 * énoncé qu'un humain a déjà accepté, et non sur une connaissance que le modèle croit avoir.
 *
 * Ce que ce fichier ne fait volontairement pas : la rubrique « ce que les sources ne disent pas ». Les lacunes se
 * comptent (`coverageOf`), elles ne se devinent pas — une section d'absences ne pourrait citer aucun passage, donc
 * le garde-fou du point 8 ne la protégerait pas.
 */

/** Les trois sections que le modèle rédige. L'ordre est celui du rapport. */
export const SYNTHESIS_SECTIONS = ['traditional', 'experimental', 'safety'] as const;
export type SynthesisSection = (typeof SYNTHESIS_SECTIONS)[number];

export const SECTION_TITLES: Readonly<Record<SynthesisSection, string>> = {
  traditional: 'Usages rapportés',
  experimental: 'Données expérimentales et cliniques',
  safety: 'Signaux de sécurité',
};

/** Une affirmation déjà acceptée par un réviseur : la seule matière de la synthèse. */
export interface SynthesisAssertion {
  category: string;
  evidenceNature: string;
  statement: string;
  population: string;
  plantPart: string;
  reference: string;
}

/** Un métabolite dont la relation à l'espèce est acceptée (ADR-0033 : un décompte d'articles, jamais une quantité). */
export interface SynthesisMetabolite {
  name: string;
  chemicalClass: string;
  articleCount: number;
}

/** Ce que le serveur accepte d'envoyer pour une synthèse : rien de plus, rien d'autre. */
export interface SynthesisInput {
  scientificName: string;
  synonyms: string[];
  assertions: SynthesisAssertion[];
  metabolites: SynthesisMetabolite[];
}

/** Une section retenue, prête à être proposée à un réviseur. */
export interface ProposedSection {
  section: SynthesisSection;
  text: string;
  quotedPassages: string[];
}

export const MAX_ASSERTIONS = 60;
export const MAX_METABOLITES = 40;
export const MIN_ASSERTIONS = 3;
const MAX_SECTION_CHARS = 2_500;
const MIN_SECTION_CHARS = 80;
const MAX_PASSAGES_PER_SECTION = 4;
const MIN_PASSAGE_CHARS = 20;
const MAX_PASSAGE_CHARS = 1_000;

export const SYNTHESIS_SYSTEM_PROMPT = [
  "Tu assistes la rédaction d'une thèse de pharmacovigilance des plantes médicinales.",
  'On te donne des affirmations documentaires qu’un réviseur humain a déjà vérifiées et acceptées, une par une.',
  'Ton travail est de les organiser en une synthèse lisible. Tu ne produis aucune connaissance nouvelle.',
  'Règles absolues :',
  "- n'ajoute aucun fait, aucun chiffre, aucune plante, aucune molécule et aucune référence qui ne soit dans ce qu'on te donne ;",
  '- ne déduis rien : si les affirmations ne le disent pas, ne l’écris pas ;',
  "- n'affirme aucun lien de cause à effet entre la plante et une manifestation, même si plusieurs affirmations vont dans le même sens ;",
  "- ne hiérarchise pas les preuves et ne conclus pas à l'efficacité ni à l'innocuité de la plante ;",
  '- chaque section doit citer au moins un passage copié mot pour mot depuis les affirmations fournies ;',
  "- si une section n'a aucune matière dans ce qu'on te donne, renvoie-la vide : une section vide est une réponse juste.",
  'Sens des trois sections :',
  "- traditional : ce que des populations, des praticiens ou des enquêtes ethnobotaniques rapportent comme usage ;",
  '- experimental : ce que des travaux de laboratoire, sur animal ou en clinique ont observé, en nommant le sujet de chaque observation ;',
  '- safety : toxicité, effets indésirables, interactions, contre-indications et populations à risque.',
  'Manière d’écrire :',
  "- attribue chaque énoncé à sa source telle qu'on te la donne (« selon », « les auteurs rapportent ») ;",
  "- dis le nombre d'affirmations qui soutiennent un point quand elles sont plusieurs, sans en faire une mesure de certitude ;",
  "- distingue toujours un usage rapporté d'un résultat mesuré ;",
  '- écris en français, en prose continue, sans titre ni liste à puces : la mise en page est faite par le rapport.',
  'Tu réponds par un objet JSON et rien d’autre.',
].join('\n');

/**
 * Construit le texte envoyé au modèle. Les seules valeurs interpolées viennent de `SynthesisInput`, dont les
 * champs sont tous des données scientifiques publiques déjà validées par un réviseur.
 */
export function buildSynthesisPrompt(input: SynthesisInput): string {
  const names = [input.scientificName, ...input.synonyms].filter(Boolean).join(' ; ');
  const assertions = input.assertions.slice(0, MAX_ASSERTIONS);
  const metabolites = input.metabolites.slice(0, MAX_METABOLITES);
  return [
    `Plante : ${input.scientificName}`,
    `Noms acceptés ou synonymes : ${names}`,
    '',
    `Affirmations documentaires acceptées par un réviseur (${assertions.length}) :`,
    '"""',
    ...assertions.map(describeAssertion),
    '"""',
    '',
    metabolites.length
      ? `Métabolites dont la présence dans cette plante est documentée et acceptée (${metabolites.length}) : ${metabolites.map(describeMetabolite).join(' ; ')}.`
      : 'Aucun métabolite accepté pour cette plante.',
    '',
    'Rédige la synthèse de ces affirmations, en trois sections.',
    'Réponds par un objet JSON de la forme :',
    '{"sections":[{"section":"…","text":"…","quotedPassages":["…"]}]}',
    `section ∈ ${SYNTHESIS_SECTIONS.join(' | ')}`,
    `text : la synthèse de cette section, au plus ${MAX_SECTION_CHARS} caractères, ou la chaîne vide si rien ne la concerne.`,
    'quotedPassages : un à quatre extraits copiés mot pour mot depuis les affirmations ci-dessus.',
  ].join('\n');
}

function describeAssertion(assertion: SynthesisAssertion): string {
  const details = [assertion.plantPart, assertion.population].filter(Boolean).join(', ');
  return [
    `- [${assertion.category} / ${assertion.evidenceNature}]`,
    assertion.statement,
    details ? `(${details})` : '',
    assertion.reference ? `— ${assertion.reference}` : '',
  ].filter(Boolean).join(' ');
}

function describeMetabolite(metabolite: SynthesisMetabolite): string {
  const parts = [metabolite.name];
  if (metabolite.chemicalClass) parts.push(`(${metabolite.chemicalClass})`);
  parts.push(metabolite.articleCount === 1 ? '1 article' : `${metabolite.articleCount} articles`);
  return parts.join(' ');
}

/**
 * Le texte dans lequel un passage cité doit se retrouver. Ce sont les énoncés validés, et eux seuls : citer la
 * consigne, une catégorie ou un nom de molécule ne vaut pas citation d'un énoncé accepté.
 */
export function citableText(input: SynthesisInput): string {
  return input.assertions.slice(0, MAX_ASSERTIONS).map((assertion) => assertion.statement).join('\n');
}

export interface SynthesisParseResult {
  kept: ProposedSection[];
  /** Sections écartées : passage absent des énoncés validés, section inconnue, texte trop court. */
  discarded: number;
}

/**
 * Relit la réponse du modèle. Une section qui ne cite aucun passage retrouvable est écartée sans être signalée au
 * modèle : une synthèse dont une phrase ne s'appuie sur rien coûte plus cher à vérifier qu'une section manquante.
 */
export function parseSynthesis(raw: string, input: SynthesisInput): SynthesisParseResult {
  const payload = extractJson(raw);
  const list = Array.isArray(payload?.['sections']) ? (payload['sections'] as unknown[]) : [];
  const haystack = citableText(input);
  const kept: ProposedSection[] = [];
  const seen = new Set<SynthesisSection>();
  let discarded = 0;
  for (const entry of list.slice(0, SYNTHESIS_SECTIONS.length * 2)) {
    const section = readSection(entry, haystack);
    // Une section rendue deux fois ne vaut pas deux sections : la première suffit, la seconde est écartée.
    if (!section || seen.has(section.section)) {
      if (entry && typeof entry === 'object' && text((entry as Record<string, unknown>)['text'], 1).length)
        discarded += 1;
      continue;
    }
    seen.add(section.section);
    kept.push(section);
  }
  kept.sort((a, b) => SYNTHESIS_SECTIONS.indexOf(a.section) - SYNTHESIS_SECTIONS.indexOf(b.section));
  return { kept, discarded };
}

function readSection(entry: unknown, haystack: string): ProposedSection | null {
  if (!entry || typeof entry !== 'object') return null;
  const row = entry as Record<string, unknown>;
  const section = text(row['section'], 40) as SynthesisSection;
  if (!SYNTHESIS_SECTIONS.includes(section)) return null;
  const body = text(row['text'], MAX_SECTION_CHARS);
  // Une section vide est une réponse admise : elle n'est simplement pas retenue.
  if (body.length < MIN_SECTION_CHARS) return null;
  const passages = Array.isArray(row['quotedPassages'])
    ? (row['quotedPassages'] as unknown[])
      .map((value) => text(value, MAX_PASSAGE_CHARS))
      .filter((passage) => containsPassage(haystack, passage))
      .slice(0, MAX_PASSAGES_PER_SECTION)
    : [];
  if (!passages.length) return null;
  return { section, text: body, quotedPassages: passages };
}

function extractJson(raw: string): Record<string, unknown> | null {
  const value = raw.trim();
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(value.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Même comparaison que pour l'extraction : casse, espaces, apostrophes et tirets typographiques ignorés. Dupliquée
 * ici plutôt qu'importée, pour que la liste blanche de la synthèse se lise dans un seul fichier.
 */
export function containsPassage(haystack: string, passage: string): boolean {
  const text = normalize(haystack);
  const needle = normalize(passage);
  return needle.length >= MIN_PASSAGE_CHARS && text.includes(needle);
}

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[’‘‛']/gu, "'")
    .replace(/[–—−]/gu, '-')
    .replace(/[“”«»"]/gu, '"')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Ce que les affirmations acceptées couvrent, et ce qu'elles laissent de côté. Un comptage, pas une inférence :
 * c'est le serveur qui le calcule, jamais le modèle, et c'est ce qui permet au rapport de dire honnêtement sur
 * quoi la synthèse se tait.
 */
export function coverageOf(
  assertions: readonly SynthesisAssertion[],
  categories: readonly string[],
): { covered: Array<{ category: string; count: number }>; missing: string[] } {
  const counts = new Map<string, number>();
  for (const assertion of assertions) counts.set(assertion.category, (counts.get(assertion.category) ?? 0) + 1);
  return {
    covered: categories.filter((category) => counts.has(category)).map((category) => ({ category, count: counts.get(category) ?? 0 })),
    missing: categories.filter((category) => !counts.has(category)),
  };
}
