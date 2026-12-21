import type { Member, Nutrition, PlanEntry, Recipe, SharedData } from '../types';

export const ZERO: Nutrition = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };

/** Wartości na 1 porcję dorosłego dla wpisu w planie (albo null, gdy nieznane). */
export function entryNutrition(e: PlanEntry, recipes: Record<string, Recipe>): Nutrition | null {
  if (e.recipeId) {
    const r = recipes[e.recipeId];
    return r && !r.deleted ? r.nutrition : null;
  }
  return e.nutrition ?? null;
}

export function entryTitle(e: PlanEntry, recipes: Record<string, Recipe>): { emoji: string; name: string } {
  if (e.recipeId) {
    const r = recipes[e.recipeId];
    if (!r || r.deleted) return { emoji: '❔', name: 'Usunięty przepis' };
    return { emoji: r.emoji || '🍽️', name: r.name };
  }
  return { emoji: '✏️', name: e.text || '—' };
}

export function scale(n: Nutrition, f: number): Nutrition {
  return {
    kcal: n.kcal * f,
    protein_g: n.protein_g * f,
    carbs_g: n.carbs_g * f,
    fat_g: n.fat_g * f,
    fiber_g: (n.fiber_g ?? 0) * f,
  };
}

export function add(a: Nutrition, b: Nutrition): Nutrition {
  return {
    kcal: a.kcal + b.kcal,
    protein_g: a.protein_g + b.protein_g,
    carbs_g: a.carbs_g + b.carbs_g,
    fat_g: a.fat_g + b.fat_g,
    fiber_g: (a.fiber_g ?? 0) + (b.fiber_g ?? 0),
  };
}

export function activeMembers(data: SharedData): Member[] {
  const order = ['tata', 'mama', 'igor'];
  return Object.values(data.members)
    .filter((m) => !m.deleted)
    .sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
    });
}

export function entriesFor(data: SharedData, date: string): PlanEntry[] {
  return Object.values(data.plan)
    .filter((e) => !e.deleted && e.date === date)
    .sort((a, b) => a.order - b.order || a.updatedAt - b.updatedAt);
}

export function eatsIt(e: PlanEntry, memberId: string): boolean {
  return !e.memberIds || e.memberIds.length === 0 || e.memberIds.includes(memberId);
}

/** Suma dnia dla każdej osoby (z uwzględnieniem wielkości porcji). */
export function dayTotals(data: SharedData, date: string) {
  const entries = entriesFor(data, date);
  return activeMembers(data).map((m) => {
    let total = { ...ZERO };
    let unknown = 0;
    for (const e of entries) {
      if (!eatsIt(e, m.id)) continue;
      const n = entryNutrition(e, data.recipes);
      if (!n) unknown++;
      else total = add(total, scale(n, m.portion));
    }
    return { member: m, total, unknown };
  });
}

export const r0 = (x: number) => Math.round(x);
export const r5 = (x: number) => Math.round(x / 5) * 5;
