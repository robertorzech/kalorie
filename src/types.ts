// ---------- Dane współdzielone (synchronizowane między telefonami) ----------

export type Slot = 'sniadanie' | 'obiad' | 'kolacja' | 'przekaska';

export const SLOTS: { id: Slot; label: string; icon: string }[] = [
  { id: 'sniadanie', label: 'Śniadanie', icon: '🥣' },
  { id: 'obiad', label: 'Obiad', icon: '🍲' },
  { id: 'kolacja', label: 'Kolacja', icon: '🥪' },
  { id: 'przekaska', label: 'Przekąska', icon: '🍎' },
];

export type Nutrition = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
};

export type Ingredient = { name: string; amount: string };

/** Wspólne pola każdego synchronizowanego obiektu. */
type Synced = {
  id: string;
  updatedAt: number;
  deleted?: boolean;
};

export type Recipe = Synced & {
  name: string;
  emoji?: string;
  description?: string;
  /** URL lub nazwa źródła, np. "Cookidoo". */
  source?: string;
  /** Na ile porcji dorosłych jest przepis. */
  servings: number;
  prepMinutes?: number;
  ingredients: Ingredient[];
  steps: string[];
  /** Wartości na 1 porcję dorosłego. */
  nutrition: Nutrition;
  /** Wskazówki dla 3-latka: co zmienić, na co uważać. */
  kidNote?: string;
  /** Do jakich posiłków pasuje. */
  slots: Slot[];
  /** Notatka AI o założeniach (np. "nie udało się otworzyć strony, odtworzone z opisu"). */
  aiNote?: string;
};

export type PlanEntry = Synced & {
  date: string; // YYYY-MM-DD
  slot: Slot;
  recipeId?: string;
  /** Wpis bez przepisu, np. "jogurt + banan". */
  text?: string;
  /** Własne wartości dla wpisu tekstowego (na porcję dorosłego). */
  nutrition?: Nutrition;
  /** Dla kogo; brak = wszyscy. */
  memberIds?: string[];
  order: number;
};

export type Member = Synced & {
  name: string;
  emoji: string;
  /** Mnożnik porcji względem porcji dorosłego (1.0). */
  portion: number;
  kcalTarget: number;
};

export type ShoppingItem = Synced & {
  name: string;
  /** Ilość, np. "2 szt.", "500 g" (opcjonalnie). */
  qty?: string;
  checked: boolean;
  createdAt: number;
  /** Przepis, z którego pochodzi pozycja (opcjonalnie). */
  recipeId?: string;
  /** Kategoria wybrana ręcznie; brak = automatyczna. */
  category?: string;
};

/** Zapamiętany wybór kategorii dla nazwy produktu (id = znormalizowana nazwa). */
export type ShoppingCategoryRule = Synced & { category: string };

export type SharedData = {
  version: 1;
  recipes: Record<string, Recipe>;
  plan: Record<string, PlanEntry>;
  members: Record<string, Member>;
  shopping: Record<string, ShoppingItem>;
  shoppingCats: Record<string, ShoppingCategoryRule>;
};

// ---------- Ustawienia lokalne (tylko na tym telefonie) ----------

export type Settings = {
  apiKey: string;
  model: string;
  ghToken: string;
  /** "właściciel/repo" — najlepiej PRYWATNE repo na dane. */
  ghRepo: string;
  ghPath: string;
  ghBranch: string;
};

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  model: 'claude-opus-5-5',
  ghToken: '',
  ghRepo: '',
  ghPath: 'jadlospis.json',
  ghBranch: '',
};

export const MODELS: { id: string; label: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (najlepszy)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (szybszy, tańszy)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (najtańszy)' },
];
