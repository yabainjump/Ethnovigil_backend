/**
 * J10 (ADR-0034) : tout ce qui part vers un fournisseur d'IA passe par ce fichier, et rien d'autre.
 *
 * Point 3 de l'ADR : seules sortent du serveur des données scientifiques publiques — le nom de l'espèce, ses
 * synonymes, les métadonnées d'une source déjà enregistrée et son résumé autorisé. Aucune donnée du terrain ne
 * peut y entrer : les types ci-dessous ne la décrivent pas, et `ai-whitelist.spec.ts` relit ce fichier pour
 * vérifier qu'il ne nomme aucune table d'enquête.
 *
 * Point 8 : une proposition qui ne cite pas un passage présent dans le texte envoyé est écartée ici même, avant
 * d'atteindre la revue. C'est ce qui écarte mécaniquement les énoncés inventés.
 */

/** Les catégories et natures de preuve que `documentary_assertions` accepte (J4.2). */
export const ASSERTION_CATEGORIES = [
  'traditional_use', 'therapeutic_indication', 'preparation', 'administration', 'toxicity',
  'adverse_effect', 'interaction', 'contraindication', 'risk_population',
] as const;

export const EVIDENCE_NATURES = [
  'traditional_report', 'field_observation', 'experimental', 'clinical', 'safety_authority',
] as const;

export type AssertionCategory = (typeof ASSERTION_CATEGORIES)[number];
export type EvidenceNature = (typeof EVIDENCE_NATURES)[number];

/** Ce que le serveur accepte d'envoyer : rien de plus, rien d'autre. */
export interface ExtractionInput {
  scientificName: string;
  synonyms: string[];
  sourceTitle: string;
  sourceContainer: string;
  sourceAuthors: string[];
  sourceYear: number | null;
  sourceDoi: string;
  authorizedAbstract: string;
}

/** Une proposition retenue, prête à devenir une affirmation `pending`. */
export interface ProposedAssertion {
  category: AssertionCategory;
  evidenceNature: EvidenceNature;
  statement: string;
  plantPart: string;
  preparation: string;
  administrationRoute: string;
  reportedDose: string;
  reportedDuration: string;
  population: string;
  quotedPassage: string;
}

export const MAX_ABSTRACT_CHARS = 12_000;
export const MAX_PROPOSALS = 12;
// Bornes reprises de `CreateAssertionDto` (J4.2) : une proposition doit pouvoir être enregistrée telle quelle.
const MAX_STATEMENT_CHARS = 5_000;
const MAX_PASSAGE_CHARS = 2_000;
const MAX_PLANT_PART_CHARS = 160;
const MAX_PREPARATION_CHARS = 1_000;
const MAX_FIELD_CHARS = 300;
const MIN_PASSAGE_CHARS = 20;

export const SYSTEM_PROMPT = [
  "Tu assistes la revue documentaire d'une thèse de pharmacovigilance des plantes médicinales.",
  "Tu ne produis jamais de connaissance : tu relèves ce qu'un résumé d'article dit, et rien de plus.",
  'Règles absolues :',
  "- n'invente aucune publication, aucun métabolite, aucun chiffre et aucun DOI ;",
  "- ne déduis rien : si le résumé ne le dit pas, ne l'écris pas ;",
  "- n'affirme aucun lien de cause à effet entre une plante et une manifestation ;",
  '- chaque proposition doit citer un passage copié mot pour mot depuis le résumé fourni ;',
  "- si le résumé ne contient aucune affirmation exploitable sur cette plante, renvoie une liste vide.",
  // Relevé sur neuf extractions réelles le 12 décembre 2026 : sans définition, le modèle lit les catégories au sens
  // courant. Un protocole d'extraction au méthanol devenait une « préparation », et une activité sur cellules une
  // « indication thérapeutique ». Les définitions ci-dessous sont celles du projet, pas celles du langage courant.
  'Sens de chaque catégorie dans ce projet :',
  "- traditional_use : usage rapporté par une population, des praticiens ou une enquête ethnobotanique ;",
  // Troisième relevé : réserver cette catégorie à l'humain ne laissait aucune case pour un résultat
  // pharmacologique expérimental, et le modèle s'abstenait sur des articles entièrement exploitables
  // (Carica papaya sur cellules humaines, Garcinia kola chez le rat). Les neuf catégories de J4.2 ont été
  // écrites pour l'enquête de terrain ; l'aide documentaire lit surtout de la pharmacologie. C'est
  // `evidenceNature` qui distingue, pas la catégorie.
  "- therapeutic_indication : effet thérapeutique recherché ou observé, chez l'humain comme dans un modèle expérimental ; nomme dans l'énoncé le sujet de l'observation, et mets experimental en nature de preuve quand ce n'est pas l'humain ;",
  "- preparation : préparation traditionnelle (décoction, macération, poudre, cataplasme) ; un protocole d'extraction de laboratoire n'en est pas une ;",
  "- administration : voie, forme ou modalités d'administration chez l'humain ;",
  "- toxicity : toxicité de la plante pour l'humain, ou dans un modèle animal qui en tient lieu ;",
  "- adverse_effect : effet indésirable rapporté chez une personne ayant consommé la plante ;",
  "- interaction : interaction avec un médicament, une autre plante ou un aliment ;",
  "- contraindication : situation où la plante ne doit pas être employée ;",
  "- risk_population : population exposée à un risque particulier (grossesse, enfant, insuffisance rénale…).",
  // Deuxième relevé, même jour : exiger que tout concerne l'usage humain a fait tomber les propositions de 37 à 2.
  // Une activité mesurée sur cellules ou sur animal reste une donnée utile à une thèse ; ce qu'il faut, c'est
  // qu'elle soit qualifiée, pas qu'elle soit jetée. C'est à cela que sert `evidenceNature`.
  'Sujet de l’étude :',
  "- relève ce que le résumé dit de cette plante, que l'étude porte sur l'humain, sur l'animal, sur des cellules ou sur un micro-organisme ;",
  "- dis dans l'énoncé sur quoi l'observation a été faite, en reprenant les termes du résumé : chez l'humain, chez le rat, in vitro, chez le poulet de chair, sur des larves ;",
  "- une activité recherchée contre un insecte, un parasite ou une bactérie est une activité de la plante, jamais une toxicité de la plante : ne la classe pas en toxicity ;",
  "- un effet observé chez un animal d'élevage n'est pas un effet indésirable chez l'humain : garde-le, mais nomme l'espèce dans l'énoncé.",
  'Attribution :',
  "- n'attribue à cette plante que ce que le résumé lui attribue ;",
  "- si le résumé attribue l'effet à une association, à un mélange ou à un autre agent, dis-le dans l'énoncé plutôt que de l'attribuer à la plante seule.",
  'Tu réponds par un objet JSON et rien d’autre.',
].join('\n');

/**
 * Construit le texte envoyé au modèle. Les seules valeurs interpolées viennent de `ExtractionInput`, dont les
 * champs sont tous des données scientifiques publiques.
 */
export function buildUserPrompt(input: ExtractionInput): string {
  const abstract = input.authorizedAbstract.slice(0, MAX_ABSTRACT_CHARS);
  const names = [input.scientificName, ...input.synonyms].filter(Boolean).join(' ; ');
  return [
    `Plante : ${input.scientificName}`,
    `Noms acceptés ou synonymes : ${names}`,
    `Source : ${describeSource(input)}`,
    '',
    'Résumé autorisé de la source :',
    '"""',
    abstract,
    '"""',
    '',
    `Relève au plus ${MAX_PROPOSALS} affirmations que ce résumé énonce au sujet de cette plante.`,
    'Réponds par un objet JSON de la forme :',
    '{"assertions":[{"category":"…","evidenceNature":"…","statement":"…","plantPart":"…","preparation":"…",',
    '"administrationRoute":"…","reportedDose":"…","reportedDuration":"…","population":"…","quotedPassage":"…"}]}',
    `category ∈ ${ASSERTION_CATEGORIES.join(' | ')}`,
    `evidenceNature ∈ ${EVIDENCE_NATURES.join(' | ')}`,
    'statement : une phrase en français, qui reformule sans interpréter.',
    'quotedPassage : un extrait copié mot pour mot depuis le résumé ci-dessus.',
    'Les champs inconnus valent la chaîne vide. Ne complète jamais un champ que le résumé ne donne pas.',
  ].join('\n');
}

function describeSource(input: ExtractionInput): string {
  const parts = [input.sourceTitle];
  if (input.sourceContainer) parts.push(input.sourceContainer);
  if (input.sourceAuthors.length) parts.push(input.sourceAuthors.slice(0, 8).join(', '));
  if (input.sourceYear) parts.push(String(input.sourceYear));
  if (input.sourceDoi) parts.push(`doi:${input.sourceDoi}`);
  return parts.filter(Boolean).join(' · ');
}

export interface ParseResult {
  kept: ProposedAssertion[];
  /** Propositions écartées : passage absent du résumé, champ hors des valeurs admises, énoncé vide. */
  discarded: number;
}

/**
 * Relit la réponse du modèle. Tout ce qui n'est pas exactement conforme est écarté sans être signalé au modèle :
 * une proposition douteuse coûte plus cher à un réviseur qu'une proposition manquante.
 */
export function parseProposals(raw: string, abstract: string): ParseResult {
  const payload = extractJson(raw);
  const list = Array.isArray(payload?.['assertions']) ? (payload['assertions'] as unknown[]) : [];
  const kept: ProposedAssertion[] = [];
  let discarded = 0;
  for (const entry of list.slice(0, MAX_PROPOSALS)) {
    const proposal = readProposal(entry, abstract);
    if (proposal) kept.push(proposal);
    else discarded += 1;
  }
  return { kept, discarded };
}

function extractJson(raw: string): Record<string, unknown> | null {
  const text = raw.trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readProposal(entry: unknown, abstract: string): ProposedAssertion | null {
  if (!entry || typeof entry !== 'object') return null;
  const row = entry as Record<string, unknown>;
  const category = text(row['category'], 40);
  const evidenceNature = text(row['evidenceNature'], 40);
  const statement = text(row['statement'], MAX_STATEMENT_CHARS);
  const quotedPassage = text(row['quotedPassage'], MAX_PASSAGE_CHARS);
  if (!ASSERTION_CATEGORIES.includes(category as AssertionCategory)) return null;
  if (!EVIDENCE_NATURES.includes(evidenceNature as EvidenceNature)) return null;
  if (statement.length < 10) return null;
  if (quotedPassage.length < MIN_PASSAGE_CHARS) return null;
  if (!containsPassage(abstract, quotedPassage)) return null;
  return {
    category: category as AssertionCategory,
    evidenceNature: evidenceNature as EvidenceNature,
    statement,
    plantPart: text(row['plantPart'], MAX_PLANT_PART_CHARS),
    preparation: text(row['preparation'], MAX_PREPARATION_CHARS),
    administrationRoute: text(row['administrationRoute'], MAX_FIELD_CHARS),
    reportedDose: text(row['reportedDose'], MAX_FIELD_CHARS),
    reportedDuration: text(row['reportedDuration'], MAX_FIELD_CHARS),
    population: text(row['population'], MAX_FIELD_CHARS),
    quotedPassage,
  };
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Le passage doit se retrouver dans le résumé. La comparaison ignore la casse, les espaces multiples, les
 * apostrophes et les tirets typographiques : un modèle qui recopie fidèlement normalise souvent ces caractères,
 * et l'exiger à l'octet près écarterait des citations honnêtes.
 */
export function containsPassage(abstract: string, passage: string): boolean {
  const haystack = normalize(abstract);
  const needle = normalize(passage);
  return needle.length >= MIN_PASSAGE_CHARS && haystack.includes(needle);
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
