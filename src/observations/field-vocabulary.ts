// Listes fermées J5/J5.1 (ADR-0019). Toute modification doit rester alignée avec le frontend.
export const PLANT_PARTS = ['leaf', 'root', 'bark', 'stem', 'fruit', 'seed', 'flower', 'bulb', 'rhizome', 'whole-plant', 'other', 'unknown'] as const;
export const PREPARATION_METHODS = ['infusion', 'decoction', 'maceration', 'cold-water-maceration', 'alcohol-maceration', 'powder', 'juice', 'poultice', 'direct-application', 'inhalation', 'other', 'unknown'] as const;
export const ADMINISTRATION_ROUTES = ['oral', 'cutaneous', 'rectal', 'ocular', 'auricular', 'nasal', 'inhaled', 'other', 'unknown'] as const;
export const DOSE_STATUSES = ['not-asked', 'reported', 'partial', 'unknown'] as const;
export const PLANT_ORIGINS = ['wild', 'cultivated', 'purchased', 'self-harvested', 'other', 'unknown'] as const;

export const BODY_SYSTEMS = ['digestive', 'neurological', 'cutaneous', 'cardiovascular', 'respiratory', 'hepatic', 'renal-urinary', 'hematological', 'immunological-allergic', 'reproductive', 'general', 'other', 'unclassified'] as const;
export const EVENT_EVOLUTIONS = ['recovered', 'resolved', 'improving', 'persisting', 'worsening', 'sequelae', 'death', 'unknown'] as const;
export const PLANT_CONTINUATIONS = ['stopped', 'reduced', 'continued', 'unknown'] as const;
export const RECHALLENGE_OUTCOMES = ['recurred', 'not-recurred', 'not-retaken', 'unknown'] as const;
export const SEVERITIES = ['mild', 'moderate', 'severe', 'unknown'] as const;
export const EVENT_CONSEQUENCES = ['none', 'plant-stopped', 'medical-consultation', 'hospitalization', 'treatment', 'temporary-incapacity', 'other'] as const;
export const CONCOMITANT_STATUSES = ['none', 'reported', 'unknown'] as const;
export const CONCOMITANT_TYPES = ['medication', 'other-plant', 'supplement', 'food', 'alcohol-substance', 'other'] as const;

// Fiche d'enquête terrain — J5.3 (ADR-0021).
export const HARVEST_PLACES = ['forest', 'field-garden', 'roadside-fallow', 'market', 'other', 'unknown'] as const;
export const HARVEST_SEASONS = ['dry-season', 'rainy-season', 'all-year', 'unknown'] as const;
export const INFORMANT_PROFILES = ['traditional-healer', 'market-vendor', 'patient-household', 'health-professional', 'other', 'unknown'] as const;
export const SEXES = ['male', 'female', 'unknown'] as const;
export const KNOWLEDGE_ANSWERS = ['yes', 'no', 'dont-know', 'not-asked'] as const;
export const MIXTURE_STATUSES = ['single', 'mixture', 'unknown'] as const;
export const MIXTURE_SUBSTANCES = ['honey', 'salt', 'lemon', 'alcohol', 'other'] as const;
export const MIXTURE_FREQUENCIES = ['always', 'often', 'sometimes', 'unknown'] as const;
export const ONSET_CATEGORIES = ['immediate', 'early', 'late', 'unknown'] as const;
export const DOSE_COMPARISONS = ['same', 'higher', 'lower', 'unknown'] as const;
export const YES_NO_UNKNOWN = ['yes', 'no', 'unknown'] as const;

// Unités de dose du terrain — ADR-0021 amendé. Un villageois dit « deux verres en bambou », jamais « 300 ml » :
// la liste part donc des contenants usuels, et les unités métriques ne viennent qu'ensuite, pour les rares cas
// mesurés. `other` et `unknown` gardent leur place : la quantité reste facultative, et la précision en toutes
// lettres (`administeredQuantity`, `doseAtEvent`) conserve les mots du répondant sans les interpréter.
export const DOSE_UNITS = ['teaspoon', 'tablespoon', 'glass', 'bamboo-glass', 'cup', 'bowl', 'bottle', 'calabash',
  'handful', 'pinch', 'drop', 'liter', 'milliliter', 'gram', 'other', 'unknown'] as const;

// Normalisation assistée des termes — J6.1 (ADR-0024).
export const NORMALIZATION_STATUSES = ['pending', 'accepted', 'modified', 'refused'] as const;
export const NORMALIZATION_ACTORS = ['none', 'collector', 'reviewer'] as const;
export const MAX_NORMALIZED_TERM_LENGTH = 160;

export const MAX_FORM_NUMBER_LENGTH = 40;
export const MAX_DOSE_AMOUNT = 10000;
export const MAX_INTAKES = 1000;
export const MAX_TREATMENT_DAYS = 3650;
export const MAX_ADVERSE_EVENTS = 50;
export const MAX_CONCOMITANT_PRODUCTS = 20;

export function sqlList(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(',');
}
