// Stan aplikacji zapisany w localStorage. Adres dzielimy z Jadłospisem, stąd prefiks "nawyki:".
import { useSyncExternalStore } from 'react';
import { today } from '../../src/lib/dates';
import { COLORS } from './look';
import type { Data, Habit, Schedule, Timer } from './types';

const DATA_KEY = 'nawyki:data:v1';
const TIMER_KEY = 'nawyki:timer:v1';

function starterData(): Data {
  const createdAt = today();
  const habits: Habit[] = [
    { id: 'angielski', name: 'Język angielski', icon: 'languages', color: COLORS[0], schedule: { type: 'daily', every: 1 }, minutes: 30, createdAt },
    { id: 'plecy', name: 'Trening pleców', icon: 'stretch', color: COLORS[1], schedule: { type: 'daily', every: 1 }, minutes: 30, createdAt },
    { id: 'trening', name: 'Trening', icon: 'dumbbell', color: COLORS[2], schedule: { type: 'weekly', times: 4 }, minutes: 0, createdAt },
    { id: 'ksiazka', name: 'Książka', icon: 'book', color: COLORS[3], schedule: { type: 'daily', every: 2 }, minutes: 30, createdAt },
  ];
  return { version: 1, habits, log: {} };
}

const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Sprawdza dane z pamięci lub z pliku kopii; rzuca błąd, gdy to nie są nawyki. */
export function parseData(raw: string): Data {
  const d = JSON.parse(raw) as Partial<Data> | null;
  if (!d || !Array.isArray(d.habits) || typeof d.log !== 'object' || !d.log) throw new Error('To nie jest kopia aplikacji Nawyki.');
  const log: Data['log'] = {};
  const habits = d.habits.map((h): Habit => {
    if (!h || typeof h.id !== 'string' || typeof h.name !== 'string') throw new Error('Plik kopii jest uszkodzony.');
    const s = h.schedule as Partial<{ type: string; every: number; times: number }> | undefined;
    const schedule: Schedule =
      s?.type === 'weekly' ? { type: 'weekly', times: clampInt(s.times, 1, 7, 1) } : { type: 'daily', every: clampInt(s?.every, 1, 30, 1) };
    const dates = d.log![h.id];
    log[h.id] = Array.isArray(dates) ? [...new Set(dates.filter(isDate))].sort() : [];
    return {
      id: h.id,
      name: h.name,
      icon: String(h.icon),
      color: COLORS.includes(h.color) ? h.color : COLORS[0],
      schedule,
      minutes: clampInt(h.minutes, 0, 600, 0),
      createdAt: isDate(h.createdAt) ? h.createdAt : today(),
    };
  });
  return { version: 1, habits, log };
}

type State = { data: Data; timer: Timer | null; saveError: boolean };

function read<T>(key: string, parse: (raw: string) => T): T | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return parse(raw);
  } catch {
    // Nie nadpisuj po cichu danych, których nie umiemy odczytać.
    localStorage.setItem(`${key}:uszkodzone`, raw);
    return null;
  }
}

const load = (): State => ({
  data: read(DATA_KEY, parseData) ?? starterData(),
  timer: read(TIMER_KEY, (r) => JSON.parse(r) as Timer | null),
  saveError: false,
});

let state = load();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch, saveError: false };
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(state.data));
    localStorage.setItem(TIMER_KEY, JSON.stringify(state.timer));
  } catch {
    state = { ...state, saveError: true };
  }
  listeners.forEach((l) => l());
}

// Druga karta z tą samą aplikacją.
window.addEventListener('storage', (e) => {
  if (e.key !== DATA_KEY && e.key !== TIMER_KEY) return;
  state = load();
  listeners.forEach((l) => l());
});

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function setDone(id: string, day: string, done: boolean) {
  const rest = (state.data.log[id] ?? []).filter((d) => d !== day);
  const dates = done ? [...rest, day].sort() : rest;
  const timer = done && state.timer?.habitId === id && state.timer.date === day ? null : state.timer;
  set({ data: { ...state.data, log: { ...state.data.log, [id]: dates } }, timer });
}

export function saveHabit(h: Habit) {
  const { habits } = state.data;
  const exists = habits.some((x) => x.id === h.id);
  set({ data: { ...state.data, habits: exists ? habits.map((x) => (x.id === h.id ? h : x)) : [...habits, h] } });
}

export function deleteHabit(id: string) {
  const log = { ...state.data.log };
  delete log[id];
  set({
    data: { ...state.data, habits: state.data.habits.filter((h) => h.id !== id), log },
    timer: state.timer?.habitId === id ? null : state.timer,
  });
}

export function replaceData(data: Data) {
  set({ data, timer: null });
}

export function exportData(): string {
  return JSON.stringify(state.data, null, 2);
}

export const timerLeft = (t: Timer) => (t.endsAt === null ? t.leftMs : Math.max(0, t.endsAt - Date.now()));

export function startTimer(h: Habit, date: string) {
  const totalMs = h.minutes * 60_000;
  set({ timer: { habitId: h.id, date, totalMs, endsAt: Date.now() + totalMs, leftMs: totalMs } });
}

export function toggleTimer() {
  const t = state.timer;
  if (!t) return;
  const leftMs = timerLeft(t);
  set({ timer: { ...t, leftMs, endsAt: t.endsAt === null ? Date.now() + leftMs : null } });
}

export function cancelTimer() {
  set({ timer: null });
}

/** Odhacza nawyk, gdy czas minął (także wtedy, gdy telefon był zablokowany). Zwraca true przy zakończeniu. */
export function finishTimerIfElapsed(): boolean {
  const t = state.timer;
  if (!t || t.endsAt === null || timerLeft(t) > 0) return false;
  setDone(t.habitId, t.date, true);
  return true;
}
