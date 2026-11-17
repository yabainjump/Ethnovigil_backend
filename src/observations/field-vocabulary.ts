// Listes fermées J5/J5.1 (ADR-0019). Toute modification doit rester alignée avec le frontend.
export const PLANT_PARTS = ['leaf', 'root', 'bark', 'stem', 'fruit', 'seed', 'flower', 'bulb', 'rhizome', 'whole-plant', 'other', 'unknown'] as const;
export const PREPARATION_METHODS = ['infusion', 'decoction', 'maceration', 'powder', 'juice', 'poultice', 'direct-application', 'inhalation', 'other', 'unknown'] as const;
export const ADMINISTRATION_ROUTES = ['oral', 'cutaneous', 'ocular', 'nasal', 'inhaled', 'other', 'unknown'] as const;
export const DOSE_STATUSES = ['not-asked', 'reported', 'partial', 'unknown'] as const;
export const PLANT_ORIGINS = ['wild', 'cultivated', 'purchased', 'self-harvested', 'other', 'unknown'] as const;

export const BODY_SYSTEMS = ['digestive', 'neurological', 'cutaneous', 'cardiovascular', 'respiratory', 'hepatic', 'renal-urinary', 'hematological', 'immunological-allergic', 'reproductive', 'general', 'other', 'unclassified'] as const;
export const EVENT_EVOLUTIONS = ['resolved', 'improving', 'persisting', 'worsening', 'unknown'] as const;
export const PLANT_CONTINUATIONS = ['stopped', 'reduced', 'continued', 'unknown'] as const;
export const RECHALLENGE_OUTCOMES = ['recurred', 'not-recurred', 'not-retaken', 'unknown'] as const;
export const SEVERITIES = ['mild', 'moderate', 'severe', 'unknown'] as const;
export const EVENT_CONSEQUENCES = ['none', 'plant-stopped', 'medical-consultation', 'hospitalization', 'treatment', 'temporary-incapacity', 'other'] as const;
export const CONCOMITANT_STATUSES = ['none', 'reported', 'unknown'] as const;
export const CONCOMITANT_TYPES = ['medication', 'other-plant', 'supplement', 'food', 'alcohol-substance', 'other'] as const;

export const MAX_ADVERSE_EVENTS = 50;
export const MAX_CONCOMITANT_PRODUCTS = 20;

export function sqlList(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(',');
}
