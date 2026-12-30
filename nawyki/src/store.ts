// Stan aplikacji. PWA zapisuje go w localStorage (adres dzielimy z Jadłospisem, stąd prefiks "nawyki:"),
// a artefakt na claude.ai w swojej bazie (cloud.ts); lokalnie trzyma wtedy tylko minutnik.
import { useSyncExternalStore } from 'react';
import { today } from '../../src/lib/dates';
import * as cloud from './cloud';
import { COLORS } from './look';
import type { Data, Habit, Schedule, Timer } from './types';

export const IS_ARTIFACT = import.meta.env.MODE === 'artefakt';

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

type State = { data: Data; timer: Timer | null; saveError: boolean; status: cloud.Status };

function read<T>(key: string, parse: (raw: string) => T): T | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    /* pamięć przeglądarki wyłączona */
  }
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
  data: IS_ARTIFACT ? { version: 1, habits: [], log: {} } : (read(DATA_KEY, parseData) ?? starterData()),
  timer: read(TIMER_KEY, (r) => JSON.parse(r) as Timer | null),
  saveError: false,
  status: IS_ARTIFACT ? 'loading' : 'ready',
});

let state = load();
const listeners = new Set<() => void>();

function show(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function set(patch: Partial<State>) {
  let saveError = false;
  const next = { ...state, ...patch };
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(next.timer));
    if (!IS_ARTIFACT) localStorage.setItem(DATA_KEY, JSON.stringify(next.data));
  } catch {
    saveError = !IS_ARTIFACT;
  }
  show({ ...patch, saveError });
}

if (IS_ARTIFACT) {
  cloud.connect({
    onData: (json) => show({ data: parseData(json) }),
    onStatus: (status) => show({ status }),
    onWriteError: () => show({ saveError: true }),
  });
}

// Druga karta z tą samą aplikacją.
window.addEventListener('storage', (e) => {
  if (e.key !== DATA_KEY && e.key !== TIMER_KEY) return;
  const { data, timer } = load();
  show(IS_ARTIFACT ? { timer } : { data, timer });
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
  if (IS_ARTIFACT) cloud.writeDone(id, day, done);
}

export function saveHabit(h: Habit) {
  const { habits } = state.data;
  const exists = habits.some((x) => x.id === h.id);
  set({ data: { ...state.data, habits: exists ? habits.map((x) => (x.id === h.id ? h : x)) : [...habits, h] } });
  if (IS_ARTIFACT) cloud.writeHabit(h, !exists);
}

export function deleteHabit(id: string) {
  const log = { ...state.data.log };
  delete log[id];
  set({
    data: { ...state.data, habits: state.data.habits.filter((h) => h.id !== id), log },
    timer: state.timer?.habitId === id ? null : state.timer,
  });
  if (IS_ARTIFACT) cloud.writeDelete(id);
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
