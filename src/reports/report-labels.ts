// Libellés français du rapport (J8.1, ADR-0030). Les listes contrôlées reprennent mot pour mot celles de l'application
// (`ethnovigil_frontend/src/app/core/models/field-vocabulary.ts`) ; toute évolution doit rester alignée.

export type ReportNature = 'terrain' | 'documentaire' | 'experimental' | 'predictif' | 'methode';

/** Les quatre natures de donnée que le rapport distingue visuellement (§ 2.4.10, 2.4.16), plus la méthode. */
export const NATURE_LABELS: Record<ReportNature, string> = {
  terrain: 'Terrain (rapporté)',
  documentaire: 'Documentaire',
  experimental: 'Expérimental (publié)',
  predictif: 'Prédiction informatique',
  methode: 'Méthode',
};

type Labels = Readonly<Record<string, string>>;

export const PLANT_PART_LABELS: Labels = {
  leaf: 'Feuille', root: 'Racine', bark: 'Écorce', stem: 'Tige', fruit: 'Fruit', seed: 'Graine', flower: 'Fleur', bulb: 'Bulbe',
  rhizome: 'Rhizome', 'whole-plant': 'Plante entière', other: 'Autre', unknown: 'Non précisé',
};
export const PREPARATION_LABELS: Labels = {
  infusion: 'Infusion', decoction: 'Décoction', maceration: 'Macération', 'cold-water-maceration': 'Macération à froid dans l’eau',
  'alcohol-maceration': 'Macération alcoolique (vin de palme, arki)', powder: 'Trituration ou poudre', juice: 'Jus',
  poultice: 'Cataplasme ou usage externe', 'direct-application': 'Application directe', inhalation: 'Inhalation', other: 'Autre', unknown: 'Non précisé',
};
export const ROUTE_LABELS: Labels = {
  oral: 'Orale', cutaneous: 'Cutanée ou friction', rectal: 'Rectale (lavement)', ocular: 'Oculaire', auricular: 'Auriculaire',
  nasal: 'Nasale', inhaled: 'Inhalée', other: 'Autre', unknown: 'Non précisée',
};
export const BODY_SYSTEM_LABELS: Labels = {
  unclassified: 'Non classé', digestive: 'Digestif', neurological: 'Neurologique', cutaneous: 'Cutané', cardiovascular: 'Cardiovasculaire',
  respiratory: 'Respiratoire', hepatic: 'Hépatique', 'renal-urinary': 'Rénal / urinaire', hematological: 'Hématologique',
  'immunological-allergic': 'Immunologique / allergique', reproductive: 'Reproductif', general: 'Général', other: 'Autre',
};
export const SEVERITY_LABELS: Labels = { unknown: 'Inconnue', mild: 'Légère', moderate: 'Modérée', severe: 'Sévère' };
export const EVOLUTION_LABELS: Labels = {
  unknown: 'Inconnue', recovered: 'Guérison sans séquelle', resolved: 'Disparue (épisode unique, ne s’est plus reproduit)',
  improving: 'En amélioration', persisting: 'Persistante', worsening: 'En aggravation', sequelae: 'Séquelles', death: 'Décès',
};
export const ONSET_LABELS: Labels = {
  unknown: 'Inconnu', immediate: 'Immédiat (moins de 2 h)', early: 'Précoce (2 à 24 h)', late: 'Tardif (plus de 24 h ou prises répétées)',
};
export const MIXTURE_LABELS: Labels = { unknown: 'Non renseigné', single: 'Plante utilisée seule', mixture: 'En mélange' };

export const ASSERTION_CATEGORY_LABELS: Labels = {
  adverse_effect: 'Effet indésirable', toxicity: 'Toxicité', interaction: 'Interaction', contraindication: 'Contre-indication',
  risk_population: 'Population à risque', traditional_use: 'Usage traditionnel', therapeutic_indication: 'Indication thérapeutique',
  preparation: 'Préparation', administration: 'Administration',
};
export const EVIDENCE_NATURE_LABELS: Labels = {
  clinical: 'Clinique', experimental: 'Expérimental', safety_authority: 'Autorité sanitaire', field_observation: 'Observation de terrain',
  traditional_report: 'Rapport traditionnel',
};
/** Une affirmation issue d'une étude expérimentale ou clinique publiée relève de la nature « expérimental ». */
export const EXPERIMENTAL_EVIDENCE = new Set(['experimental', 'clinical']);

export const TOXICITY_CATEGORY_LABELS: Labels = {
  acute: 'Toxicité aiguë', organ: 'Toxicité d’organe', endpoint: 'Effets étudiés', pathway: 'Voies de signalisation',
  mie: 'Événements moléculaires initiateurs', target: 'Cibles', metabolism: 'Métabolisme (cytochromes)', other: 'Autres',
};
export const EVIDENCE_LEVEL_LABELS: Labels = { reported: 'Rapportée', identified: 'Identifiée', quantified: 'Quantifiée' };
export const ANALYSIS_KIND_LABELS: Labels = {
  phytochemistry: 'Recherche phytochimique (LOTUS, RDKit)', manual_metabolite: 'Saisie manuelle d’un métabolite',
  toxicity_import: 'Import de prédictions toxicologiques',
};
export const ANALYSIS_STATUS_LABELS: Labels = {
  pending: 'En attente', running: 'En cours', awaiting_validation: 'À valider', completed: 'Terminée', failed: 'Échouée', cancelled: 'Annulée',
};

export const RANK_LABELS: Labels = { species: 'Espèce', subspecies: 'Sous-espèce', variety: 'Variété', form: 'Forme', genus: 'Genre', family: 'Famille' };
export const TAXONOMIC_STATUS_LABELS: Labels = { accepted: 'Accepté', synonym: 'Synonyme', doubtful: 'Douteux', unchecked: 'Non vérifié', unresolved: 'Non résolu' };

export function labelOf(labels: Labels, value: string): string { return labels[value] ?? value; }
