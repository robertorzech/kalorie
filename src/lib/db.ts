import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Meal, DayTotals } from '../types';

interface CalDB extends DBSchema {
  meals: {
    key: string;
    value: Meal;
    indexes: { 'by-date': string; 'by-timestamp': number };
  };
}

let dbPromise: Promise<IDBPDatabase<CalDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<CalDB>('calorie-pwa', 1, {
      upgrade(db) {
        const store = db.createObjectStore('meals', { keyPath: 'id' });
        store.createIndex('by-date', 'date');
        store.createIndex('by-timestamp', 'timestamp');
      },
    });
  }
  return dbPromise;
}

export async function addMeal(meal: Meal): Promise<void> {
  const db = await getDB();
  await db.put('meals', meal);
}

export async function updateMeal(meal: Meal): Promise<void> {
  const db = await getDB();
  await db.put('meals', meal);
}

export async function deleteMeal(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('meals', id);
}

export async function getMealsForDate(date: string): Promise<Meal[]> {
  const db = await getDB();
  const meals = await db.getAllFromIndex('meals', 'by-date', date);
  return meals.sort((a, b) => a.timestamp - b.timestamp);
}

export async function getAllMeals(): Promise<Meal[]> {
  const db = await getDB();
  return db.getAllFromIndex('meals', 'by-timestamp');
}

export async function clearAll(): Promise<void> {
  const db = await getDB();
  await db.clear('meals');
}

export function totalsForMeals(meals: Meal[]): Omit<DayTotals, 'date'> {
  return meals.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.kcal,
      protein_g: acc.protein_g + m.protein_g,
      carbs_g: acc.carbs_g + m.carbs_g,
      fat_g: acc.fat_g + m.fat_g,
      meals: acc.meals + 1,
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, meals: 0 },
  );
}

export async function getDayTotals(daysBack: number): Promise<DayTotals[]> {
  const all = await getAllMeals();
  const byDate = new Map<string, Meal[]>();
  for (const m of all) {
    if (!byDate.has(m.date)) byDate.set(m.date, []);
    byDate.get(m.date)!.push(m);
  }
  const out: DayTotals[] = [];
  for (const [date, meals] of byDate) {
    out.push({ date, ...totalsForMeals(meals) });
  }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  return out.slice(0, daysBack);
}
