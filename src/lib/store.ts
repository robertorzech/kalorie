// Stan aplikacji: dane współdzielone + ustawienia lokalne + synchronizacja z GitHubem.
// Scalanie: każdy obiekt (przepis, wpis w planie, osoba) ma updatedAt — wygrywa nowszy.
// Usunięcia to "nagrobki" (deleted: true), żeby drugi telefon też je zobaczył.

import { useSyncExternalStore } from 'react';
import {
  DEFAULT_SETTINGS,
  type Member,
  type PlanEntry,
  type Recipe,
  type Settings,
  type SharedData,
  type ShoppingItem,
} from '../types';
import { ConflictError, readFile, writeFile } from './github';
import { normalizeName } from './categories';

const DATA_KEY = 'jadlospis:data:v1';
const SETTINGS_KEY = 'jadlospis:settings:v1';
const TOMBSTONE_TTL = 60 * 24 * 3600 * 1000;

export const DEFAULT_MEMBERS: Record<string, Member> = {
  tata: { id: 'tata', name: 'Tata', emoji: '🧔', portion: 1, kcalTarget: 2500, updatedAt: 0 },
  mama: { id: 'mama', name: 'Mama', emoji: '👩', portion: 0.8, kcalTarget: 2000, updatedAt: 0 },
  igor: { id: 'igor', name: 'Igor', emoji: '👦', portion: 0.45, kcalTarget: 1300, updatedAt: 0 },
};

export type SyncStatus = {
  state: 'off' | 'idle' | 'syncing' | 'error';
  message?: string;
  lastSync?: number;
};

type State = {
  data: SharedData;
  settings: Settings;
  sync: SyncStatus;
};

function emptyData(): SharedData {
  return { version: 1, recipes: {}, plan: {}, members: { ...DEFAULT_MEMBERS }, shopping: {}, shoppingCats: {} };
}

function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function initialData(): SharedData {
  const d = loadJSON<SharedData>(DATA_KEY);
  if (!d) return emptyData();
  return { ...emptyData(), ...d, members: { ...DEFAULT_MEMBERS, ...(d.members ?? {}) } };
}

function isConfigured(s: Settings) {
  return Boolean(s.ghToken.trim() && s.ghRepo.trim().includes('/'));
}

let state: State = {
  data: initialData(),
  settings: { ...DEFAULT_SETTINGS, ...(loadJSON<Partial<Settings>>(SETTINGS_KEY) ?? {}) },
  sync: { state: 'off' },
};
if (isConfigured(state.settings)) state.sync = { state: 'idle' };

const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}
function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  emit();
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selector(state),
  );
}
export function getState(): State {
  return state;
}

// ---------- scalanie ----------

function mergeMap<T extends { id: string; updatedAt: number; deleted?: boolean }>(
  a: Record<string, T> = {},
  b: Record<string, T> = {},
): Record<string, T> {
  const out: Record<string, T> = {};
  const cutoff = Date.now() - TOMBSTONE_TTL;
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[id];
    const y = b[id];
    const win = !x ? y : !y ? x : y.updatedAt > x.updatedAt ? y : x;
    if (win.deleted && win.updatedAt < cutoff) continue;
    out[id] = win;
  }
  return out;
}

export function mergeData(a: SharedData, b: SharedData): SharedData {
  return {
    version: 1,
    recipes: mergeMap(a.recipes, b.recipes),
    plan: mergeMap(a.plan, b.plan),
    members: mergeMap(a.members, b.members),
    shopping: mergeMap(a.shopping, b.shopping),
    shoppingCats: mergeMap(a.shoppingCats, b.shoppingCats),
  };
}

/** JSON z posortowanymi kluczami — stabilny diff w gicie i łatwe porównanie. */
export function stableStringify(v: unknown, indent = 0): string {
  const sort = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(sort);
    if (x && typeof x === 'object') {
      return Object.fromEntries(
        Object.keys(x as object)
          .sort()
          .map((k) => [k, sort((x as Record<string, unknown>)[k])]),
      );
    }
    return x;
  };
  return JSON.stringify(sort(v), null, indent);
}

// ---------- zapis lokalny ----------

function setData(data: SharedData, scheduleSync = true) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
  setState({ data });
  if (scheduleSync) queueSync();
}

export function saveSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  setState({ settings, sync: isConfigured(settings) ? { ...state.sync, state: 'idle', message: undefined } : { state: 'off' } });
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function upsertRecipe(r: Recipe) {
  const data = state.data;
  setData({ ...data, recipes: { ...data.recipes, [r.id]: { ...r, updatedAt: Date.now() } } });
}

export function deleteRecipe(id: string) {
  const r = state.data.recipes[id];
  if (!r) return;
  upsertRecipe({ ...r, deleted: true });
}

export function upsertEntry(e: PlanEntry) {
  const data = state.data;
  setData({ ...data, plan: { ...data.plan, [e.id]: { ...e, updatedAt: Date.now() } } });
}

export function deleteEntry(id: string) {
  const e = state.data.plan[id];
  if (!e) return;
  upsertEntry({ ...e, deleted: true });
}

export function upsertMember(m: Member) {
  const data = state.data;
  setData({ ...data, members: { ...data.members, [m.id]: { ...m, updatedAt: Date.now() } } });
}

// ---------- lista zakupów ----------

export function upsertShopping(items: ShoppingItem[]) {
  if (!items.length) return;
  const data = state.data;
  const now = Date.now();
  const shopping = { ...data.shopping };
  for (const it of items) shopping[it.id] = { ...it, updatedAt: now };
  setData({ ...data, shopping });
}

export function addShopping(entries: { name: string; qty?: string; recipeId?: string }[]) {
  const now = Date.now();
  upsertShopping(
    entries
      .filter((e) => e.name.trim())
      .map((e, i) => ({
        id: newId(),
        updatedAt: now,
        createdAt: now + i,
        name: e.name.trim(),
        qty: e.qty?.trim() || undefined,
        recipeId: e.recipeId,
        checked: false,
      })),
  );
}

/** Ręczna zmiana kategorii: zapisuje ją przy pozycji i zapamiętuje dla tej nazwy produktu. */
export function setShoppingCategory(item: ShoppingItem, category: string) {
  const data = state.data;
  const now = Date.now();
  const key = normalizeName(item.name);
  setData({
    ...data,
    shopping: { ...data.shopping, [item.id]: { ...item, category, updatedAt: now } },
    shoppingCats: { ...data.shoppingCats, [key]: { id: key, category, updatedAt: now } },
  });
}

export function deleteShopping(ids: string[]) {
  const items = ids.map((id) => state.data.shopping[id]).filter(Boolean);
  upsertShopping(items.map((it) => ({ ...it, deleted: true })));
}

export function replaceAllData(d: SharedData) {
  // Import kopii zapasowej: podbijamy updatedAt, żeby wygrał z danymi zdalnymi.
  const now = Date.now();
  const bump = <T extends { updatedAt: number }>(m: Record<string, T> = {}) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, updatedAt: now }]));
  setData(
    mergeData(state.data, {
      version: 1,
      recipes: bump(d.recipes),
      plan: bump(d.plan),
      members: bump(d.members),
      shopping: bump(d.shopping),
      shoppingCats: bump(d.shoppingCats),
    }),
  );
}

// ---------- synchronizacja ----------

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let again = false;

function queueSync(delay = 1200) {
  if (!isConfigured(state.settings)) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  const s = state.settings;
  if (!isConfigured(s)) {
    setState({ sync: { state: 'off' } });
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  setState({ sync: { ...state.sync, state: 'syncing' } });
  try {
    for (let attempt = 0; ; attempt++) {
      const remote = await readFile(s);
      let remoteData: SharedData | null = null;
      if (remote) {
        try {
          remoteData = JSON.parse(remote.text) as SharedData;
        } catch {
          throw new Error('Plik z danymi na GitHubie jest uszkodzony (niepoprawny JSON).');
        }
      }
      const merged = remoteData ? mergeData(state.data, remoteData) : state.data;
      const mergedText = stableStringify(merged, 1);
      if (stableStringify(merged, 1) !== stableStringify(state.data, 1)) setData(merged, false);
      if (remoteData && stableStringify(remoteData, 1) === mergedText) break; // nic do wysłania
      try {
        await writeFile(s, mergedText + '\n', remote?.sha, `Jadłospis: aktualizacja ${new Date().toLocaleString('pl-PL')}`);
        break;
      } catch (e) {
        if (e instanceof ConflictError && attempt < 4) continue; // drugi telefon zapisał w międzyczasie
        throw e;
      }
    }
    setState({ sync: { state: 'idle', lastSync: Date.now() } });
  } catch (e) {
    setState({ sync: { state: 'error', message: (e as Error).message, lastSync: state.sync.lastSync } });
  } finally {
    running = false;
    if (again) {
      again = false;
      queueSync(200);
    }
  }
}

export function startAutoSync() {
  queueSync(100);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') queueSync(100);
  });
  window.addEventListener('online', () => queueSync(100));
  setInterval(() => {
    if (document.visibilityState === 'visible') queueSync(0);
  }, 45_000);
}

// ---------- link do konfiguracji drugiego telefonu ----------

type SetupPayload = Partial<Pick<Settings, 'ghToken' | 'ghRepo' | 'ghPath' | 'ghBranch' | 'apiKey' | 'model'>>;

export function makeSetupLink(includeApiKey: boolean): string {
  const s = state.settings;
  const p: SetupPayload = { ghToken: s.ghToken, ghRepo: s.ghRepo, ghPath: s.ghPath, ghBranch: s.ghBranch, model: s.model };
  if (includeApiKey) p.apiKey = s.apiKey;
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(p))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${location.origin}${location.pathname}#setup=${enc}`;
}

/** Czyta #setup=... z adresu (link od drugiej osoby) i zapisuje ustawienia. */
export function consumeSetupLink(): boolean {
  const m = location.hash.match(/setup=([A-Za-z0-9_-]+)/);
  if (!m) return false;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const p = JSON.parse(decodeURIComponent(escape(atob(b64)))) as SetupPayload;
    const patch: Partial<Settings> = {};
    for (const k of ['ghToken', 'ghRepo', 'ghPath', 'ghBranch', 'apiKey', 'model'] as const) {
      if (typeof p[k] === 'string' && (p[k] as string).length) patch[k] = p[k] as string;
    }
    if (p.ghBranch === '') patch.ghBranch = '';
    saveSettings(patch);
    history.replaceState(null, '', location.pathname + location.search);
    return true;
  } catch {
    return false;
  }
}
