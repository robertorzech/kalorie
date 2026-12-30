// Czysta logika nawyków: kiedy wypadają, serie i skuteczność.
import { addDays, dayShort, fromISO, shortDate, weekStart } from '../../src/lib/dates';
import type { Habit } from './types';

/** Liczba dni między datami. Zaokrąglenie wyrównuje zmianę czasu. */
export function diffDays(from: string, to: string): number {
  return Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / 86_400_000);
}

export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const h = n % 100;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}

export function lastBefore(dates: string[], day: string): string | undefined {
  return dates.filter((d) => d < day).at(-1);
}

/** Dzienny nawyk wypada po `every` dniach od ostatniego wykonania; pominięty czeka aż do odhaczenia. */
export function isDue(h: Habit, dates: string[], day: string): boolean {
  if (h.schedule.type === 'weekly') return false;
  const last = lastBefore(dates, day);
  return !last || diffDays(last, day) >= h.schedule.every;
}

export function countInWeek(dates: string[], day: string): number {
  const start = weekStart(day);
  const end = addDays(start, 6);
  return dates.filter((d) => d >= start && d <= end).length;
}

export function streaks(h: Habit, dates: string[], today: string): { current: number; best: number } {
  // Tygodniowe liczymy w tygodniach z osiągniętym celem, dzienne w kolejnych wykonaniach.
  let steps = dates;
  let maxGap = h.schedule.type === 'daily' ? h.schedule.every : 7;
  if (h.schedule.type === 'weekly') {
    const { times } = h.schedule;
    steps = [...new Set(dates.map(weekStart))].filter((w) => countInWeek(dates, w) >= times);
  }
  let run = 0;
  let best = 0;
  steps.forEach((d, i) => {
    run = i > 0 && diffDays(steps[i - 1], d) <= maxGap ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const last = steps.at(-1);
  const now = h.schedule.type === 'weekly' ? weekStart(today) : today;
  return { current: last && diffDays(last, now) <= maxGap ? run : 0, best };
}

export function streakLabel(h: Habit, n: number): string {
  if (h.schedule.type === 'weekly') return `${n} ${plural(n, 'tydzień', 'tygodnie', 'tygodni')}`;
  if (h.schedule.every === 1) return `${n} ${plural(n, 'dzień', 'dni', 'dni')}`;
  return `${n} ${plural(n, 'raz', 'razy', 'razy')}`;
}

/** Skuteczność z ostatnich 30 dni (0–100) albo null, gdy nie ma jeszcze czego liczyć. */
export function successRate(h: Habit, dates: string[], today: string): number | null {
  // Dzisiejszy dzień liczy się dopiero po odhaczeniu, żeby rano wynik nie spadał.
  const end = dates.includes(today) ? today : addDays(today, -1);
  const first = dates[0] && dates[0] < h.createdAt ? dates[0] : h.createdAt;
  const windowStart = addDays(end, -29);
  const start = first > windowStart ? first : windowStart;
  const days = diffDays(start, end) + 1;
  if (days < 1) return null;
  const done = dates.filter((d) => d >= start && d <= end).length;
  const perDay = h.schedule.type === 'daily' ? 1 / h.schedule.every : h.schedule.times / 7;
  const expected = Math.max(1, Math.floor(days * perDay));
  return Math.min(100, Math.round((done / expected) * 100));
}

export function scheduleLabel(h: Pick<Habit, 'schedule' | 'minutes'>): string {
  const s = h.schedule;
  const freq =
    s.type === 'weekly' ? `${s.times}× w tygodniu` : s.every === 1 ? 'codziennie' : s.every === 2 ? 'co drugi dzień' : `co ${s.every} dni`;
  return h.minutes ? `${h.minutes} min, ${freq}` : freq[0].toUpperCase() + freq.slice(1);
}

export function relativeDay(day: string, today: string): string {
  const n = diffDays(today, day);
  if (n === 0) return 'dziś';
  if (n === 1) return 'jutro';
  if (n === -1) return 'wczoraj';
  return `${dayShort(day)}, ${shortDate(day)}`;
}
