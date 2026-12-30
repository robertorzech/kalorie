// Zapis danych: zawsze w telefonie (localStorage), a po podłączeniu także w pliku JSON
// w PRYWATNYM repozytorium GitHub. Adres robertorzech.github.io dzielimy z innymi aplikacjami,
// dlatego wszystkie klucze mają prefiks "grosz:".

const DATA_KEY = 'grosz:data:v1';
const SETTINGS_KEY = 'grosz:settings:v1';
const FILE = 'grosz.json';
const empty = () => ({ version: 1, expenses: {}, categories: {} });
const catKey = s => String(s).toLocaleLowerCase('pl-PL').replace(/\s+/g, ' ').trim();
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Sprawdza wczytane dane i zostawia tylko poprawne wpisy. */
export function parseData(raw) {
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.expenses)) throw new Error('To nie jest kopia danych z Grosz do grosza.');
  const d = empty();
  for (const [id, e] of Object.entries(raw.expenses)) {
    if (!isObj(e) || !/^[\w-]{1,80}$/.test(id) || id === '__proto__') continue;
    const updatedAt = Number(e.updatedAt) || 0;
    if (e.deleted === true) { d.expenses[id] = { deleted: true, updatedAt }; continue; }
    if (!(Number(e.amount) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
    d.expenses[id] = { ...e, amount: Number(e.amount), month: e.date.slice(0, 7), updatedAt };
  }
  for (const c of Object.values(isObj(raw.categories) ? raw.categories : {})) {
    if (isObj(c) && typeof c.name === 'string' && c.name.trim()) {
      d.categories[catKey(c.name)] = { name: c.name.slice(0, 32), slot: Number.isInteger(c.slot) ? c.slot : 99 };
    }
  }
  return d;
}

/** Łączy dwie wersje: dla każdego wpisu wygrywa nowsza zmiana, usunięcia też są zmianą. */
export function mergeData(a, b) {
  const out = { version: 1, expenses: { ...a.expenses }, categories: { ...a.categories, ...b.categories } };
  for (const [id, e] of Object.entries(b.expenses)) {
    const cur = out.expenses[id];
    if (!cur || e.updatedAt > cur.updatedAt || (e.updatedAt === cur.updatedAt && stable(e) > stable(cur))) out.expenses[id] = e;
  }
  return out;
}

function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

/* ---------- telefon ---------- */
function load() {
  const raw = localStorage.getItem(DATA_KEY);
  if (!raw) return empty();
  try { return parseData(JSON.parse(raw)); }
  catch { localStorage.setItem(DATA_KEY + ':uszkodzone', raw); return empty(); }
}
let data = load();
const expWatchers = new Set(), catWatchers = new Set(), statusWatchers = new Set();
const alive = () => Object.entries(data.expenses).filter(([, e]) => !e.deleted).map(([id, e]) => ({ id, ...e }));
const cats = () => Object.values(data.categories).sort((a, b) => a.slot - b.slot);
const META = { fromCache: false };
function emit() {
  const list = alive();
  for (const w of expWatchers) w.cb(list.filter(e => w.months.includes(e.month)), META);
  for (const cb of catWatchers) cb(cats(), META);
}
function commit(next) {
  // Inna karta mogła coś dopisać od ostatniego odczytu.
  const merged = mergeData(load(), next);
  try { localStorage.setItem(DATA_KEY, JSON.stringify(merged)); }
  catch { throw { code: 'quota_exceeded' }; }
  data = merged;
  setTimeout(emit, 0);
}
function setExpense(id, value) {
  const prev = data.expenses[id];
  const updatedAt = Math.max(Date.now(), (prev?.updatedAt || 0) + 1);
  commit({ ...data, expenses: { ...data.expenses, [id]: { ...value, updatedAt } } });
  scheduleSync();
}
addEventListener('storage', e => { if (e.key === DATA_KEY) { data = load(); emit(); } });

export const store = {
  kind: 'local',
  watchCategories(cb) { catWatchers.add(cb); setTimeout(() => cb(cats(), META), 0); return () => catWatchers.delete(cb); },
  watchExpenses(months, cb) {
    const w = { months, cb };
    expWatchers.add(w);
    setTimeout(() => { if (expWatchers.has(w)) cb(alive().filter(e => months.includes(e.month)), META); }, 0);
    return () => expWatchers.delete(w);
  },
  newId: () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
  async put(id, value) { setExpense(id, value); },
  async patch(id, value) {
    const cur = data.expenses[id];
    if (!cur || cur.deleted) throw { code: 'invalid_argument' };
    setExpense(id, { ...cur, ...value });
  },
  async remove(id) { setExpense(id, { deleted: true }); },
  async saveCategories(list) {
    const categories = { ...data.categories };
    for (const c of list) categories[catKey(c.name)] = { name: c.name, slot: c.slot };
    commit({ ...data, categories });
    scheduleSync();
  },
};

/* ---------- ustawienia i kopia ---------- */
export function getSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { /* domyślne */ }
  return { claudeKey: '', model: 'claude-opus-5-6', repo: '', token: '', ...s };
}
export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  verifiedRepo = null;
  return next;
}
export const exportJSON = () => JSON.stringify(data, null, 1);
export function importJSON(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('Tego pliku nie da się odczytać. Wybierz plik .json z kopią.'); }
  const incoming = parseData(raw);
  const before = new Set(alive().map(e => e.id));
  commit(mergeData(data, incoming));
  scheduleSync();
  return alive().filter(e => !before.has(e.id)).length;
}

/* ---------- GitHub ---------- */
let status = { state: 'local', message: '' };
let verifiedRepo = null, timer = null, running = null, again = false;
export function onStatus(cb) { statusWatchers.add(cb); cb(status); }
function setStatus(state, message = '') { status = { state, message }; statusWatchers.forEach(cb => cb(status)); }

const b64 = s => { const u = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < u.length; i += 0x8000) r += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(r); };

async function gh(s, path, init = {}, accept = 'application/vnd.github+json') {
  try {
    return await fetch(`https://api.github.com/repos/${s.repo}${path}`, {
      ...init, cache: 'no-store',
      headers: { Authorization: `Bearer ${s.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch { throw new Error('Brak połączenia z GitHubem. Zmiany są zapisane w telefonie.'); }
}
function explain(res) {
  if (res.status === 401) return new Error('GitHub odrzucił token. Sprawdź, czy jest cały i czy nie wygasł.');
  if (res.status === 403) return new Error('Token nie ma uprawnień. Potrzebuje „Contents: Read and write”.');
  if (res.status === 404) return new Error('Nie widzę tego repozytorium. Sprawdź nazwę i czy token ma do niego dostęp.');
  return new Error(`GitHub odpowiedział błędem ${res.status}. Spróbuj ponownie za chwilę.`);
}
async function verifyRepo(s) {
  if (verifiedRepo === s.repo) return;
  if (!/^[\w.-]+\/[\w.-]+$/.test(s.repo)) throw new Error('Podaj repozytorium w postaci właściciel/nazwa.');
  const res = await gh(s, '');
  if (!res.ok) throw explain(res);
  if ((await res.json()).private !== true) throw new Error('To repozytorium jest publiczne. Wydatki zapisuję tylko w prywatnym.');
  verifiedRepo = s.repo;
}
async function syncOnce(s) {
  await verifyRepo(s);
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await gh(s, `/contents/${FILE}`);
    let sha, remote = empty();
    if (res.ok) {
      sha = (await res.json()).sha;
      // Treść po numerze wersji, żeby zapis zawsze odnosił się do tego, co przeczytaliśmy.
      const raw = await gh(s, `/git/blobs/${sha}`, {}, 'application/vnd.github.raw+json');
      if (!raw.ok) throw explain(raw);
      try { remote = parseData(JSON.parse(await raw.text())); }
      catch { throw new Error(`Plik ${FILE} w repozytorium jest uszkodzony. Niczego w nim nie zmieniam.`); }
    } else if (res.status !== 404) throw explain(res);
    if (stable(mergeData(data, remote)) !== stable(data)) commit(mergeData(data, remote));
    if (sha && stable(data) === stable(remote)) return;
    const put = await gh(s, `/contents/${FILE}`, {
      method: 'PUT',
      body: JSON.stringify({ message: 'Grosz do grosza: zapis', content: b64(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) }),
    });
    if (put.ok) return;
    if (put.status !== 409 && put.status !== 422) throw explain(put);
    await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
  }
  throw new Error('Drugi telefon zapisuje w tym samym czasie. Spróbuję ponownie za chwilę.');
}
export function syncNow() {
  const s = getSettings();
  if (!s.repo || !s.token) { setStatus('local'); return Promise.resolve(); }
  if (running) { again = true; return running; }
  setStatus('busy');
  running = (async () => {
    try {
      do { again = false; await syncOnce(getSettings()); } while (again);
      setStatus('synced');
    } catch (e) {
      setStatus('error', e?.code === 'quota_exceeded' ? 'Brak miejsca w pamięci telefonu.' : e.message);
    } finally { running = null; }
  })();
  return running;
}
function scheduleSync() { clearTimeout(timer); timer = setTimeout(syncNow, 1200); }
addEventListener('online', syncNow);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
setInterval(() => { if (!document.hidden) syncNow(); }, 60000);
