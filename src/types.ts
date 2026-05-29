export type MealItem = {
  name: string;
  qty_g?: number;
};

export type Meal = {
  id: string;
  // ISO timestamp of when meal was logged
  timestamp: number;
  // YYYY-MM-DD in local time. Used as the day-bucket index in IndexedDB.
  date: string;
  transcript: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  items: MealItem[];
  // 0..1 — how sure was Claude. < 0.6 surfaces a warning in UI.
  confidence: number;
  note?: string;
  // If user manually adjusted portion, we store the factor relative to the original Claude estimate.
  // 1.0 = unchanged. 2.0 = doubled portion. We re-derive kcal/macros from base values × factor.
  portionFactor?: number;
};

export type Settings = {
  kcalLimit: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  apiKey: string;
  model: string;
  speechLang: string;
};

export const DEFAULT_SETTINGS: Settings = {
  kcalLimit: 2400,
  proteinTarget: 150,
  carbsTarget: 260,
  fatTarget: 80,
  apiKey: '',
  model: 'claude-haiku-4-5-20251001',
  speechLang: 'pl-PL',
};

export type DayTotals = {
  date: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  meals: number;
};
