import { store, onStatus, syncNow, getSettings, saveSettings, exportJSON, importJSON } from './store.js';
import { askJSON, MODELS, CATEGORY_SCHEMA, RECEIPT_SCHEMA } from './claude.js';

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const MONTHS = ['styczeń','luty','marzec','kwiecień','maj','czerwiec','lipiec','sierpień','wrzesień','październik','listopad','grudzień'];
const MONTHS_GEN = ['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const MONTHS_LOC = ['styczniu','lutym','marcu','kwietniu','maju','czerwcu','lipcu','sierpniu','wrześniu','październiku','listopadzie','grudniu'];
const MONTHS_SHORT = ['sty','lut','mar','kwi','maj','cze','lip','sie','wrz','paź','lis','gru'];
const WEEKDAYS = ['nd','pn','wt','śr','cz','pt','sb'];
const NONE = '__none';
const ICON_RECEIPT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>';
const ICON_X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ymOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const today = () => ymd(new Date());
const thisMonth = () => ymOf(new Date());
const addDays = k => { const d = new Date(); d.setDate(d.getDate() + k); return ymd(d); };
const shiftMonth = (m, k) => { const [y, mo] = m.split('-').map(Number); return ymOf(new Date(y, mo - 1 + k, 1)); };
const monthIdx = m => Number(m.slice(5, 7)) - 1;
const daysIn = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const cap = s => s ? s.charAt(0).toLocaleUpperCase('pl-PL') + s.slice(1) : s;
const norm = s => String(s || '').toLocaleLowerCase('pl-PL').replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const nf2 = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 });
const toCents = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
const money = c => nf2.format(c / 100);
const round2 = v => Math.round(v * 100) / 100;
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; if (n === 1) return one; if (a >= 2 && a <= 4 && !(b >= 12 && b <= 14)) return few; return many; };
const compact = c => { const v = c / 100; return v >= 10000 ? nf1.format(v / 1000) + ' tys.' : nf0.format(Math.round(v)); };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- parsing typed entries ---------- */
const AMOUNT_RE = /(\d{1,3}(?:[  ]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)\s*(złotych|zlotych|złote|zlote|zł\.?|zl\.?|pln)?/gi;
function parseOne(raw) {
  let text = String(raw).trim();
  let date = today();
  const n = norm(text);
  if (/(^|\s)przedwczoraj(\s|$)/.test(n)) { date = addDays(-2); text = text.replace(/przedwczoraj/i, ' '); }
  else if (/(^|\s)wczoraj(\s|$)/.test(n)) { date = addDays(-1); text = text.replace(/wczoraj/i, ' '); }
  const ms = [...text.matchAll(AMOUNT_RE)];
  if (!ms.length) return { raw: String(raw).trim(), amount: null, desc: cap(text.replace(/\s+/g, ' ').trim()), date };
  const m = ms.find(x => x[3]) || ms[ms.length - 1];
  const amount = Number(m[1].replace(/[  ]/g, '') + '.' + (m[2] ? m[2].padEnd(2, '0') : '00'));
  const rest = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length))
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:+\-–]+|[\s,.;:+\-–]+$/g, '')
    .replace(/\s+(za|na)$/i, '')
    .trim();
  return { raw: String(raw).trim(), amount: amount > 0 ? round2(amount) : null, desc: cap(rest) || 'Wydatek', date };
}
function splitEntries(text) {
  const lead = norm(text).match(/^(przedwczoraj|wczoraj)\s/);
  const pieces = text.split(/\s*(?:;|\n|\+|,(?=\s))\s*/).map(s => s.trim()).filter(Boolean);
  if (pieces.length > 1) {
    const ps = pieces.map((s, i) => parseOne(i > 0 && lead ? lead[1] + ' ' + s : s));
    if (ps.every(p => p.amount)) return ps;
  }
  return [parseOne(text)];
}
function parseAmountField(v) {
  const s = String(v || '').replace(/[\s ]/g, '').replace(/(zł|zl|pln)\.?$/i, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? round2(n) : NaN;
}

/* keyword fallback, used only when Claude is unavailable */
const RULES = [
  ['Paliwo', /paliw|benzyn|tankow|orlen|\bbp\b|shell|circle ?k|\bamic\b|\bmoya\b|\blpg\b|diesel|\bpb ?95/],
  ['Rachunki', /\bprad|\bgaz\b|\bwod[ay]\b|czynsz|internet|telefon|abonament|rachun|faktur|tauron|\bpge\b|enea|energa|orange|\bplay\b|t-mobile|smieci|ogrzewan/],
  ['Zdrowie', /aptek|\bleki?\b|lekarz|dentyst|stomatolog|badani|szpital|okulist|fizjo/],
  ['Dom', /ikea|castorama|leroy|\bobi\b|jysk|meble|remont|chemi|rossmann|\bhebe\b|sprzatan/],
  ['Ubrania', /ubran|\bbut[ya]?\b|kurtk|spodni|koszul|sukienk|\bzara\b|h&m|reserved|sinsay|cropp|\bccc\b|zalando|vinted/],
  ['Dzieci', /dzieci|dziecka|przedszkol|zlobek|zabawk|szkol|pieluch|kieszonkow/],
  ['Zwierzęta', /\bpies|\bpsa\b|\bkot|weteryn|karma|zoolog/],
  ['Prezenty', /prezent|urodzin|imienin|kwiat|\bslub|wesel/],
  ['Rozrywka', /\bkino|netflix|spotify|\bhbo|disney|koncert|teatr|\bgr[ay]\b|ksiazk|empik|basen|silowni|bowling|wycieczk/],
  ['Transport', /bilet|\buber\b|\bbolt\b|taxi|taksowk|parking|autostrad|\bpkp\b|intercity|\bmpk\b|\bztm\b|pociag|autobus|myjni|mechanik|wulkaniz|opony|przeglad/],
  ['Jedzenie na mieście', /restaur|pizz|kebab|obiad|lunch|kolacj|\bkaw[aey]\b|kawiar|\bcafe|mcdonald|\bkfc\b|burger|sushi|pyszne|glovo|wolt|bistro|\blody/],
  ['Zakupy spożywcze', /zakup|spozyw|biedronk|lidl|zabk|kaufland|auchan|carrefour|netto|\bdino\b|stokrotk|lewiatan|polomarket|aldi|warzyw|owoc|pieczyw|chleb|bulk|mleko|miesn|wedlin|sklep/],
];
function localGuess(text) {
  const n = norm(text);
  for (const [name, re] of RULES) if (re.test(n)) return name;
  return 'Inne';
}

/* ---------- state ---------- */
const S = {
  month: thisMonth(),
  expenses: [],
  categories: [],
  localCats: new Map(),
  filter: null,
  loading: true,
  slow: false,
  loadError: null,
  mode: 'local',
  sync: { state: 'local', message: '' },
  inflight: new Set(),
};
let sampleOff = false;
const canAsk = () => hasKey && !sampleOff;

/* one write at a time per document */
const chains = new Map();
function enqueue(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  chains.set(key, next);
  next.finally(() => { if (chains.get(key) === next) chains.delete(key); }).catch(() => {});
  return next;
}

/* ---------- start: dane z telefonu ---------- */
let hasKey = !!getSettings().claudeKey;
S.mode = store.kind;
store.watchCategories(list => {
  const clean = list.slice();
  for (const [k, cat] of S.localCats) {
    if (clean.some(x => norm(x.name) === k)) S.localCats.delete(k);
    else clean.push(cat);
  }
  S.categories = clean;
  render();
});
onStatus(s => { S.sync = s; renderTop(); renderSyncStatus(); });

let unsubExp = null, subKey = '', loadTimer = null;
function windowFor(m) {
  const cur = thisMonth();
  const end = (m <= cur && m >= shiftMonth(cur, -5)) ? cur : m;
  return [-5, -4, -3, -2, -1, 0].map(k => shiftMonth(end, k));
}
function ensureSubscription() {
  const win = windowFor(S.month);
  const prev = shiftMonth(S.month, -1);
  const months = win.includes(prev) ? win : [prev, ...win];
  const key = months.join(',');
  if (key === subKey) return;
  subKey = key;
  if (unsubExp) unsubExp();
  S.loading = true; S.slow = false; S.loadError = null;
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => { if (S.loading) { S.slow = true; render(); } }, 10000);
  unsubExp = store.watchExpenses(months, (list, meta) => {
    S.expenses = list;
    if (!meta || !meta.fromCache) { S.loading = false; S.slow = false; clearTimeout(loadTimer); }
    else if (list.length) S.loading = false;
    render();
  }, err => {
    clearTimeout(loadTimer);
    S.loading = false; S.slow = false; S.loadError = err || { code: 'unavailable' };
    render();
  });
}

/* ---------- categories ---------- */
function findCat(name) {
  if (!name) return null;
  const k = norm(name);
  return S.categories.find(c => norm(c.name) === k) || null;
}
function colorFor(key) {
  if (!key || key === NONE) return 'var(--s0)';
  const c = findCat(key);
  return c && c.slot < 8 ? `var(--s${c.slot + 1})` : 'var(--s0)';
}
function cleanCatName(name) {
  const s = String(name || '').replace(/["„”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 32);
  return cap(s);
}
function ensureCategory(name) {
  const clean = cleanCatName(name);
  if (!clean) return null;
  const ex = findCat(clean);
  if (ex) return ex.name;
  const slot = S.categories.reduce((m, c) => Math.max(m, c.slot < 99 ? c.slot : -1), -1) + 1;
  const cat = { name: clean, slot };
  S.categories = [...S.categories, cat];
  S.localCats.set(norm(clean), cat);
  const list = S.categories.map(c => ({ name: c.name, slot: c.slot }));
  enqueue('budget', () => store.saveCategories(list)).catch(report);
  return clean;
}

/* ---------- Claude: categorise typed entries ---------- */
const catQ = [];
let catRunning = false;
function catPrompt(batch) {
  const existing = S.categories.map(c => `"${c.name}"`);
  return [
    'Jesteś asystentem domowego budżetu w Polsce. Przypisz każdy wydatek do jednej kategorii.',
    '',
    'Kategorie, które użytkownik już ma: ' + (existing.length ? existing.join(', ') : '(jeszcze żadnych, utwórz pierwsze)'),
    '',
    'Zasady:',
    '- Jeśli wydatek pasuje do istniejącej kategorii, użyj jej nazwy dokładnie tak, jak jest zapisana.',
    '- Nową kategorię twórz tylko wtedy, gdy żadna istniejąca nie pasuje. Nazwa po polsku, 1–3 słowa, ogólna, z wielkiej litery. Dobre przykłady: "Paliwo", "Zakupy spożywcze", "Jedzenie na mieście", "Rachunki", "Transport", "Zdrowie", "Dom", "Ubrania", "Rozrywka", "Dzieci", "Prezenty", "Subskrypcje".',
    '- Nie twórz kategorii z nazwy sklepu ani pojedynczego produktu.',
    '- description: wpis użytkownika z poprawioną pisownią i wielką literą, bez kwoty i waluty, max 40 znaków (np. "zakupy biedronka" → "Zakupy w Biedronce", "paliwo" → "Paliwo").',
    '',
    'Wydatki:',
    JSON.stringify(batch.map(b => ({ id: b.id, wpis: b.raw, kwota: b.amount }))),
    '',
    'W polu items zwróć jeden obiekt na każdy wydatek, z tym samym id.',
  ].join('\n');
}
function queueCategorize(items) {
  for (const it of items) { S.inflight.add(it.id); catQ.push(it); }
  render();
  if (!catRunning) runCategorize();
}
async function runCategorize() {
  catRunning = true;
  while (catQ.length) {
    const batch = catQ.splice(0, 25);
    let res = null;
    if (canAsk()) {
      try {
        res = (await askJSON(catPrompt(batch), { schema: CATEGORY_SCHEMA })).items;
      } catch (e) {
        const code = e && e.code;
        if (code === 'bad_key') { sampleOff = true; hint('Claude odrzucił klucz API. Kategorie dobieram według słów kluczowych.', { ms: 8000, action: { label: 'Ustawienia', fn: openSettings } }); }
        else if (code === 'rate_limited') hint('Za dużo zapytań do Claude. Tym razem kategoria według słów kluczowych.', { ms: 6000 });
        else if (code !== 'offline') hint((e && e.message) || 'Claude nie odpowiedział. Tym razem kategoria według słów kluczowych.', { ms: 6000 });
      }
    }
    for (const it of batch) {
      S.inflight.delete(it.id);
      const cur = S.expenses.find(x => x.id === it.id);
      if (cur && cur.auto === 'manual') continue;
      const r = res && res.find(x => x && String(x.id) === it.id);
      const fromAI = !!(r && typeof r.category === 'string' && r.category.trim());
      const name = ensureCategory(fromAI ? r.category : localGuess(it.raw));
      const patch = { category: name, status: 'ok', auto: fromAI ? 'ai' : 'local' };
      if (fromAI && typeof r.description === 'string' && r.description.trim()) patch.description = cap(r.description.trim().slice(0, 80));
      enqueue(it.id, () => store.patch(it.id, patch)).catch(() => {});
    }
    render();
  }
  catRunning = false;
}

/* ---------- adding from the entry bar ---------- */
async function addFromText(text) {
  const parsed = splitEntries(text);
  const good = parsed.filter(p => p.amount);
  if (!good.length) { hint('Nie widzę kwoty. Wpisz np. „obiad 45” albo „paliwo 200 zł”.', { warn: true, ms: 6000 }); return; }
  $('entry').value = '';
  const toAsk = [];
  const offline = !canAsk();
  for (const p of good) {
    const id = store.newId();
    const doc = {
      amount: p.amount, description: p.desc, category: null, status: 'pending', auto: null,
      date: p.date, month: p.date.slice(0, 7), createdAt: Date.now(), source: 'text', raw: p.raw.slice(0, 200),
    };
    if (offline) { doc.category = ensureCategory(localGuess(p.raw)); doc.status = 'ok'; doc.auto = 'local'; }
    enqueue(id, () => store.put(id, doc)).catch(report);
    if (!offline) toAsk.push({ id, raw: p.raw, amount: p.amount });
  }
  if (toAsk.length) queueCategorize(toAsk);
  const first = good[0];
  if (good.length === 1) {
    const where = first.date.slice(0, 7) !== S.month ? ` (${MONTHS[monthIdx(first.date.slice(0, 7))]})` : '';
    hint(`Dodano: ${first.desc}, ${money(toCents(first.amount))} zł${where}`);
  } else {
    hint(`Dodano ${good.length} ${plural(good.length, 'wydatek', 'wydatki', 'wydatków')}.`);
  }
}

/* ---------- rendering ---------- */
const monthItems = m => S.expenses.filter(e => e.month === m);
const sumCents = items => items.reduce((s, e) => s + toCents(e.amount), 0);
function groupByCat(items) {
  const map = new Map();
  for (const e of items) {
    const k = e.category || NONE;
    const g = map.get(k) || { key: k, name: e.category || 'Bez kategorii', cents: 0, n: 0 };
    g.cents += toCents(e.amount); g.n++;
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}
const pctLabel = (part, whole) => { if (!whole) return '0%'; const p = part / whole * 100; return p > 0 && p < 1 ? '<1%' : Math.round(p) + '%'; };

function render() {
  renderTop();
  renderReceipt();
  renderTrend();
  renderLedger();
}
function renderTop() {
  const sy = $('sync');
  sy.dataset.mode = S.sync.state;
  sy.textContent = { local: 'w telefonie', busy: 'zapisuję', synced: 'zapisane', error: 'błąd zapisu' }[S.sync.state];
  let msg = '';
  if (S.loadError) msg = 'Nie mogę wczytać zapisanych wydatków. Odśwież stronę.';
  else if (S.sync.state === 'error') msg = `Synchronizacja: ${S.sync.message}`;
  const b = $('banner');
  b.textContent = msg; b.hidden = !msg;
}
function renderReceipt() {
  const m = S.month, mi = monthIdx(m), cur = m === thisMonth();
  $('r-month').textContent = `${cap(MONTHS[mi])} ${m.slice(0, 4)}`;
  $('r-sub').textContent = cur ? `stan na ${new Date().getDate()} ${MONTHS_GEN[mi]}` : 'miesiąc zamknięty';
  $('next').disabled = m >= thisMonth();
  const items = monthItems(m), tot = sumCents(items);
  $('total').textContent = money(tot);
  const meta = $('meta');
  if ((S.loading) && !items.length) meta.innerHTML = '<span>Wczytuję wydatki…</span>';
  else if (!items.length) meta.innerHTML = `<span>Brak wpisów w ${MONTHS_LOC[mi]}</span>`;
  else {
    const parts = [];
    const prevM = shiftMonth(m, -1), pmi = monthIdx(prevM);
    let prev = monthItems(prevM), label;
    if (cur) {
      const d = new Date().getDate();
      prev = prev.filter(e => Number(String(e.date || '').slice(8, 10)) <= d);
      label = d === 1 ? `vs 1 ${MONTHS_SHORT[pmi]}` : `vs 1–${d} ${MONTHS_SHORT[pmi]}`;
    } else label = `vs ${MONTHS[pmi]}`;
    const pt = sumCents(prev);
    if (pt > 0) {
      const pct = Math.round((tot - pt) / pt * 100);
      const cls = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
      const arrow = pct > 0 ? '↑' : pct < 0 ? '↓' : '=';
      const word = pct > 0 ? 'więcej' : pct < 0 ? 'mniej' : 'tyle samo';
      parts.push(`<span class="delta"><span class="pill ${cls}" aria-label="${Math.abs(pct)}% ${word}">${arrow} ${Math.abs(pct)}%</span>${esc(label)}</span>`);
    }
    const days = cur ? new Date().getDate() : daysIn(m);
    parts.push(`<span>śr. ${nf0.format(tot / 100 / days)} zł/dzień</span>`);
    parts.push(`<span>${items.length} ${plural(items.length, 'wpis', 'wpisy', 'wpisów')}</span>`);
    meta.innerHTML = parts.join('<span class="sep" aria-hidden="true">·</span>');
  }
  const groups = groupByCat(items);
  const seg = $('segbar');
  seg.classList.toggle('empty', !groups.length);
  seg.innerHTML = groups.map(g => `<i style="flex:${g.cents} 1 0;--c:${colorFor(g.key)}"></i>`).join('');
  seg.setAttribute('aria-label', groups.length ? 'Podział wydatków: ' + groups.map(g => `${g.name} ${pctLabel(g.cents, tot)}`).join(', ') : 'Brak wydatków');
  const max = groups.length ? groups[0].cents || 1 : 1;
  $('cats').innerHTML = groups.map(g => `<li><button class="cat" type="button" data-cat="${esc(g.key)}" aria-pressed="${S.filter === g.key}" style="--c:${colorFor(g.key)}"><span class="dot"></span><span class="name">${esc(g.name)}</span><span class="amt">${money(g.cents)}</span><span class="pct">${pctLabel(g.cents, tot)}</span><span class="bar"><i style="width:${(g.cents / max * 100).toFixed(1)}%"></i></span></button></li>`).join('');
  $('cats').hidden = !groups.length;
  $('cats-cut').hidden = !groups.length;
}
function renderTrend() {
  const win = windowFor(S.month);
  const tots = win.map(mm => sumCents(monthItems(mm)));
  const max = Math.max(...tots, 1);
  $('cols').innerHTML = win.map((mm, i) => {
    const mi = monthIdx(mm), sel = mm === S.month;
    const h = tots[i] ? Math.max(2, tots[i] / max * 100) : 0;
    return `<button class="col" type="button" data-month="${mm}"${sel ? ' aria-current="true"' : ''} aria-label="${cap(MONTHS[mi])} ${mm.slice(0, 4)}: ${money(tots[i])} zł"><span class="col-val">${compact(tots[i])}</span><span class="col-track"><span class="col-bar" style="height:${h.toFixed(1)}%"></span></span><span class="col-lab">${MONTHS_SHORT[mi]}</span></button>`;
  }).join('');
  const closed = win.map((mm, i) => [mm, tots[i]]).filter(([mm, t]) => t > 0 && mm !== thisMonth());
  $('trend-note').textContent = closed.length ? `śr. ${compact(closed.reduce((s, [, t]) => s + t, 0) / closed.length)} zł / mies.` : '';
}
function dayLabel(d) {
  if (d === today()) return 'Dziś';
  if (d === addDays(-1)) return 'Wczoraj';
  const [y, mo, da] = d.split('-').map(Number);
  const dt = new Date(y, mo - 1, da);
  return `${WEEKDAYS[dt.getDay()]}, ${da} ${MONTHS_SHORT[mo - 1]}`;
}
function renderLedger() {
  const host = $('ledger');
  const all = monthItems(S.month);
  let items = all;
  const fb = $('filter');
  if (S.filter) {
    fb.hidden = false;
    fb.innerHTML = `<span>${esc(S.filter === NONE ? 'Bez kategorii' : S.filter)}</span>${ICON_X}`;
    fb.setAttribute('aria-label', 'Wyłącz filtr kategorii');
    items = items.filter(e => (e.category || NONE) === S.filter);
  } else fb.hidden = true;

  let html = '';
  const stale = all.filter(e => !e.category && !S.inflight.has(e.id));
  if (stale.length && canAsk()) {
    html += `<div class="notice"><span>${stale.length} ${plural(stale.length, 'wpis czeka', 'wpisy czekają', 'wpisów czeka')} na kategorię.</span><button type="button" data-act="cat-stale">Kategoryzuj</button></div>`;
  }
  if (!items.length) {
    if ((S.loading) && !S.loadError) html += '<p class="muted">Wczytuję wydatki…</p>';
    else if (S.filter) html += `<p class="muted">Brak wydatków w tej kategorii w ${MONTHS_LOC[monthIdx(S.month)]}.</p>`;
    else if (!S.expenses.length) {
      html += `<div class="empty-card"><h3>Dodaj pierwszy wydatek</h3><p>Wpisz na dole, na co i ile wydano. Aplikacja przypisze kategorię, a kwota trafi do podsumowania miesiąca.</p><div class="examples">${['paliwo 200 zł', 'zakupy Biedronka 350', 'apteka 42,90', 'wczoraj pizza 64'].map(x => `<button class="ex" type="button" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div><p>Masz już wydatki w poprzedniej wersji? Wczytaj plik z kopią.</p><button class="btn-ghost" type="button" data-act="settings">Otwórz ustawienia</button></div>`;
    } else html += `<p class="muted">Brak wydatków w ${MONTHS_LOC[monthIdx(S.month)]}. Dodaj wpis na dole ekranu.</p>`;
    host.innerHTML = html;
    return;
  }
  items = items.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  const days = new Map();
  for (const e of items) { const d = isDate(e.date) ? e.date : today(); if (!days.has(d)) days.set(d, []); days.get(d).push(e); }
  for (const [d, list] of days) {
    html += `<div class="day"><div class="day-head"><span>${esc(dayLabel(d))}</span><span>${money(sumCents(list))} zł</span></div><ul class="txs">`;
    for (const e of list) {
      const key = e.category || NONE;
      const working = S.inflight.has(e.id);
      const cat = working ? '<span class="working">Claude dobiera kategorię…</span>'
        : e.category ? esc(e.category) : 'Bez kategorii · stuknij, aby ustawić';
      const initial = esc((e.category || e.description || '•').trim().charAt(0).toLocaleUpperCase('pl-PL'));
      html += `<li><button class="tx" type="button" data-id="${esc(e.id)}" style="--c:${colorFor(key)}"><span class="tx-ico" aria-hidden="true">${e.source === 'receipt' ? ICON_RECEIPT : initial}</span><span class="tx-main"><span class="tx-desc">${esc(e.description || 'Wydatek')}</span><span class="tx-cat"><i></i>${cat}</span></span><span class="tx-amt">${money(toCents(e.amount))} zł</span></button></li>`;
    }
    html += '</ul></div>';
  }
  host.innerHTML = html;
}

/* ---------- status line above the entry bar ---------- */
let hintTimer = null;
function hint(msg, opts = {}) {
  const h = $('hint');
  clearTimeout(hintTimer);
  h.className = 'hint' + (opts.warn ? ' warn' : '');
  h.textContent = msg || '';
  if (opts.action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'hint-act'; b.textContent = opts.action.label;
    b.addEventListener('click', () => { opts.action.fn(); h.textContent = ''; });
    h.append(' ', b);
  }
  if (msg) hintTimer = setTimeout(() => { h.textContent = ''; }, opts.ms || 4500);
}
function report(err) {
  const code = err && err.code;
  if (code === 'invalid_argument') hint('Nie udało się zapisać. Ten wpis został w międzyczasie usunięty.', { warn: true, ms: 7000 });
  else if (code === 'quota_exceeded') hint('Brak miejsca w pamięci telefonu. Zapisz kopię w ustawieniach.', { warn: true, ms: 7000 });
  else hint('Nie udało się zapisać zmian. Spróbuj ponownie.', { warn: true, ms: 7000 });
}

/* ---------- bottom sheet: edit + receipt ---------- */
let sheetCtx = null, formCat = null, newCatMode = false, lastFocus = null, delTimer = null;
function openSheet(title, ctx) {
  sheetCtx = ctx;
  $('sheet-title').textContent = title;
  $('f-err').textContent = '';
  resetDel();
  const edit = ctx.mode === 'edit';
  $('f-del').hidden = !edit;
  $('f-ai').hidden = !(edit && canAsk());
  $('f-save').textContent = edit ? 'Zapisz' : 'Dodaj wydatek';
  $('f-save').disabled = false;
  $('rc').hidden = ctx.mode !== 'receipt';
  lastFocus = document.activeElement;
  $('scrim').hidden = false;
  document.documentElement.classList.add('locked');
  setTimeout(() => $('sheet').focus(), 20);
}
function closeSheet() {
  const ctx = sheetCtx;
  sheetCtx = null;
  if (ctx && ctx.mode === 'receipt') {
    if (ctx.ctl) ctx.ctl.abort();
    if (ctx.url) URL.revokeObjectURL(ctx.url);
  }
  $('scrim').hidden = true;
  $('rc-img').removeAttribute('src');
  document.documentElement.classList.remove('locked');
  if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus();
}
function resetDel() {
  clearTimeout(delTimer); delTimer = null;
  $('f-del').textContent = 'Usuń';
  $('f-del').classList.remove('armed');
}
function fillForm({ amount, date, description, category, items }) {
  $('f-amount').value = amount ? Number(amount).toFixed(2).replace('.', ',') : '';
  $('f-date').value = isDate(date) ? date : today();
  $('f-date').max = today();
  $('f-desc').value = description || '';
  formCat = category || null;
  newCatMode = false;
  $('f-newcat').value = '';
  $('f-newcat-wrap').hidden = true;
  renderCatPicker();
  const list = Array.isArray(items) ? items : [];
  $('f-items').hidden = !list.length;
  $('f-items').open = false;
  $('f-items-n').textContent = list.length;
  $('f-items-list').innerHTML = list.map(it => `<li><span>${esc(it.name)}</span><span>${it.price !== null && Number.isFinite(Number(it.price)) ? money(toCents(it.price)) : ''}</span></li>`).join('');
}
function renderCatPicker() {
  const names = S.categories.map(c => c.name);
  if (formCat && !findCat(formCat)) names.unshift(formCat);
  const sel = n => !newCatMode && !!formCat && norm(formCat) === norm(n);
  $('f-cats').innerHTML = names.map(n => `<button type="button" class="cp" role="radio" aria-checked="${sel(n)}" data-cp="${esc(n)}" style="--c:${colorFor(n)}"><i></i>${esc(n)}${findCat(n) ? '' : ' <small>nowa</small>'}</button>`).join('')
    + `<button type="button" class="cp new" role="radio" aria-checked="${newCatMode}" data-cp-new="1">+ Nowa kategoria</button>`;
}
function openEdit(id) {
  const e = S.expenses.find(x => x.id === id);
  if (!e) return;
  openSheet('Edytuj wydatek', { mode: 'edit', id });
  fillForm(e);
}

/* receipts */
async function toJpeg(file, max = 2000) {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
    return blob || file;
  } catch { return file; }
}
function receiptPrompt() {
  const existing = S.categories.map(c => `"${c.name}"`);
  return [
    'Na zdjęciu powinien być paragon albo rachunek (najczęściej polski paragon fiskalny). Odczytaj go dla aplikacji do budżetu domowego.',
    `Dzisiaj jest ${today()}.`,
    'Kategorie, które użytkownik już ma: ' + (existing.length ? existing.join(', ') : '(jeszcze żadnych)'),
    '',
    'Przykład dobrze wypełnionych pól:',
    '{"isReceipt": true, "amount": 123.45, "store": "Biedronka", "date": "2026-11-02", "description": "Biedronka: pieczywo, nabiał, warzywa", "category": "Zakupy spożywcze", "items": [{"name": "Mleko UHT 2% 1 l", "price": 3.99}]}',
    '',
    'Zasady:',
    '- amount: kwota do zapłaty (SUMA PLN / DO ZAPŁATY) po rabatach, liczba z kropką dziesiętną.',
    '- store: krótka nazwa sklepu lub firmy z nagłówka (bez "sp. z o.o." i adresu) albo null.',
    '- date: data sprzedaży w formacie RRRR-MM-DD albo null, jeśli jest nieczytelna.',
    '- description: nazwa sklepu i 2–4 główne grupy kupionych rzeczy, po polsku, max 60 znaków.',
    '- category: jedna kategoria dla całego paragonu. Użyj istniejącej, jeśli pasuje. Inaczej utwórz nową: po polsku, 1–3 słowa, ogólną, z wielkiej litery (np. "Zakupy spożywcze", "Paliwo", "Dom", "Zdrowie", "Jedzenie na mieście").',
    '- items: najwyżej 30 pozycji; rozwiń oczywiste skróty z paragonu; price to końcowa cena pozycji.',
    '- Jeśli to nie jest paragon albo nie da się odczytać kwoty, ustaw isReceipt na false, a w reason podaj krótki powód po polsku. W pozostałych polach wpisz wtedy null, a items zostaw puste.',
  ].join('\n');
}
function setRc(state, msg) {
  $('rc').dataset.state = state;
  $('rc-msg').textContent = msg;
  $('rc-stop').hidden = state !== 'busy';
  $('rc-retry').hidden = state !== 'retry';
  $('f-save').disabled = state === 'busy';
}
function receiptError(e) {
  const code = e && e.code;
  if (code === 'cancelled') return ['retry', 'Przerwano odczyt. Uzupełnij pola ręcznie albo spróbuj ponownie.'];
  if (code === 'bad_key') { sampleOff = true; return ['done', 'Claude odrzucił klucz API. Popraw go w ustawieniach albo uzupełnij pola ręcznie.']; }
  if (code === 'offline') return ['retry', 'Brak połączenia z Claude. Uzupełnij pola ręcznie albo spróbuj ponownie.'];
  if (code === 'image_rejected') return ['done', 'Nie mogę otworzyć tego zdjęcia. Zamknij okno i zrób zdjęcie jeszcze raz.'];
  if (code === 'rate_limited') return ['retry', 'Za dużo zapytań do Claude w krótkim czasie. Spróbuj za chwilę albo uzupełnij pola ręcznie.'];
  if (code === 'refused') return ['done', 'Claude nie odczytał tego zdjęcia. Uzupełnij pola ręcznie.'];
  if (code === 'api_error' && e.message) return ['done', `${e.message} Uzupełnij pola ręcznie.`];
  return ['retry', 'Nie udało się odczytać paragonu. Spróbuj ponownie albo uzupełnij pola ręcznie.'];
}
async function startReceipt(file) {
  const blob = await toJpeg(file);
  const url = URL.createObjectURL(blob);
  openSheet('Wydatek z paragonu', { mode: 'receipt', blob, url, ctl: null, store: null, items: [] });
  $('rc-img').src = url;
  fillForm({ amount: null, date: today(), description: '', category: null, items: [] });
  readReceipt();
}
async function readReceipt() {
  const ctx = sheetCtx;
  if (!ctx || ctx.mode !== 'receipt') return;
  if (!canAsk()) { setRc('done', 'Claude jest teraz niedostępny. Uzupełnij pola ręcznie.'); return; }
  ctx.ctl = new AbortController();
  setRc('busy', 'Czytam paragon… zwykle trwa to kilkanaście sekund.');
  try {
    const r = await askJSON(receiptPrompt(), { schema: RECEIPT_SCHEMA, images: [ctx.blob], signal: ctx.ctl.signal, effort: 'medium' });
    if (sheetCtx !== ctx) return;
    if (!r || typeof r !== 'object' || r.isReceipt === false) {
      setRc('done', r && r.reason ? `Nie rozpoznaję paragonu: ${String(r.reason).slice(0, 140)}` : 'To zdjęcie nie wygląda na paragon. Uzupełnij pola ręcznie albo zrób nowe zdjęcie.');
      return;
    }
    const amount = r.amount === null ? NaN : parseAmountField(r.amount);
    let date = isDate(r.date) ? r.date : null;
    let dateNote = '';
    if (date && (date > today() || date < addDays(-400))) date = null;
    if (!date) { date = today(); dateNote = ' Daty nie udało się odczytać, ustawiono dzisiejszą.'; }
    const items = (Array.isArray(r.items) ? r.items : []).slice(0, 40)
      .filter(it => it && typeof it.name === 'string' && it.name.trim())
      .map(it => ({ name: it.name.trim().slice(0, 80), price: typeof it.price === 'number' ? round2(it.price) : null }));
    ctx.store = typeof r.store === 'string' ? r.store.trim().slice(0, 60) : null;
    ctx.items = items;
    const cat = typeof r.category === 'string' && r.category.trim() ? (findCat(r.category) ? findCat(r.category).name : cleanCatName(r.category)) : null;
    fillForm({
      amount: amount > 0 ? amount : null,
      date,
      description: cap(String(r.description || ctx.store || 'Zakupy').trim().slice(0, 80)),
      category: cat,
      items,
    });
    setRc('done', (amount > 0 ? 'Gotowe. Sprawdź dane i dodaj wydatek.' : 'Nie udało się odczytać kwoty. Wpisz ją ręcznie.') + dateNote);
  } catch (e) {
    if (sheetCtx !== ctx) return;
    const [state, msg] = receiptError(e);
    setRc(state, msg);
  }
}

/* ---------- events ---------- */
$('composer').addEventListener('submit', ev => {
  ev.preventDefault();
  const text = $('entry').value.trim();
  if (!text) { $('entry').focus(); return; }
  addFromText(text);
});
$('photo').addEventListener('change', () => {
  const f = $('photo').files && $('photo').files[0];
  $('photo').value = '';
  if (f) startReceipt(f);
});
$('prev').addEventListener('click', () => { S.month = shiftMonth(S.month, -1); ensureSubscription(); render(); });
$('next').addEventListener('click', () => { if (S.month < thisMonth()) { S.month = shiftMonth(S.month, 1); ensureSubscription(); render(); } });
$('cols').addEventListener('click', ev => {
  const b = ev.target.closest('.col');
  if (!b) return;
  S.month = b.dataset.month; ensureSubscription(); render();
});
$('cats').addEventListener('click', ev => {
  const b = ev.target.closest('.cat');
  if (!b) return;
  const k = b.dataset.cat;
  S.filter = S.filter === k ? null : k;
  render();
  if (S.filter) $('ledger-sec').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
});
$('filter').addEventListener('click', () => { S.filter = null; render(); });
$('ledger').addEventListener('click', ev => {
  const ex = ev.target.closest('[data-ex]');
  if (ex) { const inp = $('entry'); inp.value = ex.dataset.ex; inp.focus(); return; }
  if (ev.target.closest('[data-act="settings"]')) { openSettings(); return; }
  const act = ev.target.closest('[data-act="cat-stale"]');
  if (act) {
    const stale = monthItems(S.month).filter(e => !e.category && !S.inflight.has(e.id));
    queueCategorize(stale.map(e => ({ id: e.id, raw: e.raw || e.description || '', amount: e.amount })));
    return;
  }
  const tx = ev.target.closest('.tx');
  if (tx) openEdit(tx.dataset.id);
});
$('f-cats').addEventListener('click', ev => {
  const b = ev.target.closest('.cp');
  if (!b) return;
  if (b.dataset.cpNew) {
    newCatMode = true;
    $('f-newcat-wrap').hidden = false;
    renderCatPicker();
    $('f-newcat').focus();
  } else {
    newCatMode = false;
    formCat = b.dataset.cp;
    $('f-newcat-wrap').hidden = true;
    renderCatPicker();
  }
});
$('sheet-close').addEventListener('click', closeSheet);
$('scrim').addEventListener('click', ev => { if (ev.target === $('scrim')) closeSheet(); });
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (!$('set').hidden) closeSettings(); else if (!$('scrim').hidden) closeSheet();
});
$('rc-stop').addEventListener('click', () => { if (sheetCtx && sheetCtx.ctl) sheetCtx.ctl.abort(); });
$('rc-retry').addEventListener('click', () => readReceipt());
$('f-ai').addEventListener('click', () => {
  if (!sheetCtx || sheetCtx.mode !== 'edit') return;
  const e = S.expenses.find(x => x.id === sheetCtx.id);
  closeSheet();
  if (!e) return;
  if (e.auto === 'manual') enqueue(e.id, () => store.patch(e.id, { auto: null })).catch(() => {});
  queueCategorize([{ id: e.id, raw: e.raw || e.description || '', amount: e.amount }]);
});
$('f-del').addEventListener('click', () => {
  if (!sheetCtx || sheetCtx.mode !== 'edit') return;
  if (!delTimer) {
    $('f-del').textContent = 'Na pewno usunąć?';
    $('f-del').classList.add('armed');
    delTimer = setTimeout(resetDel, 4000);
    return;
  }
  const id = sheetCtx.id;
  const e = S.expenses.find(x => x.id === id);
  resetDel();
  closeSheet();
  enqueue(id, () => store.remove(id)).then(() => {
    hint('Usunięto wpis.', {
      ms: 7000,
      action: e ? { label: 'Cofnij', fn: () => { const { id: _drop, ...data } = e; enqueue(id, () => store.put(id, data)).catch(report); } } : null,
    });
  }).catch(report);
});
$('ef').addEventListener('submit', async ev => {
  ev.preventDefault();
  const ctx = sheetCtx;
  if (!ctx) return;
  const amount = parseAmountField($('f-amount').value);
  if (!(amount > 0)) { $('f-err').textContent = 'Podaj kwotę większą od zera, np. 42,90.'; $('f-amount').focus(); return; }
  if (amount > 10000000) { $('f-err').textContent = 'Ta kwota wygląda na pomyłkę. Sprawdź ją.'; $('f-amount').focus(); return; }
  const date = isDate($('f-date').value) ? $('f-date').value : today();
  const description = cap($('f-desc').value.trim()) || 'Wydatek';
  let rawCat = newCatMode ? $('f-newcat').value : formCat;
  if (newCatMode && !String(rawCat || '').trim()) { $('f-err').textContent = 'Wpisz nazwę nowej kategorii albo wybierz istniejącą.'; $('f-newcat').focus(); return; }
  const category = rawCat ? ensureCategory(rawCat) : null;
  const month = date.slice(0, 7);
  if (ctx.mode === 'edit') {
    const id = ctx.id;
    closeSheet();
    enqueue(id, () => store.patch(id, { amount, date, month, description, category, status: category ? 'ok' : 'pending', auto: 'manual' }))
      .then(() => hint('Zapisano zmiany.'))
      .catch(report);
  } else {
    const id = store.newId();
    const doc = {
      amount, date, month, description, category, status: category ? 'ok' : 'pending', auto: category ? 'ai' : null,
      createdAt: Date.now(), source: 'receipt', store: ctx.store || null, items: ctx.items || [],
    };
    closeSheet();
    enqueue(id, () => store.put(id, doc)).then(() => {
      hint(month === S.month ? `Dodano z paragonu: ${money(toCents(amount))} zł.` : `Dodano z paragonu do ${MONTHS_GEN[monthIdx(month)]} ${month.slice(0, 4)}.`);
    }).catch(report);
  }
});

/* ---------- ustawienia ---------- */
let setFocus = null;
function openSettings() {
  const s = getSettings();
  $('s-key').value = s.claudeKey;
  $('s-model').innerHTML = MODELS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
  $('s-model').value = s.model;
  $('s-repo').value = s.repo;
  $('s-token').value = s.token;
  $('s-copy').textContent = '';
  renderSyncStatus();
  setFocus = document.activeElement;
  $('set').hidden = false;
  document.documentElement.classList.add('locked');
  setTimeout(() => $('set-sheet').focus(), 20);
}
function closeSettings() {
  $('set').hidden = true;
  document.documentElement.classList.remove('locked');
  if (setFocus && document.contains(setFocus)) setFocus.focus();
}
function renderSyncStatus() {
  const { state, message } = S.sync;
  $('s-sync').textContent = { local: 'Wydatki są zapisane tylko w tym telefonie.', busy: 'Łączę z GitHubem…', synced: 'Połączono. Wydatki są zapisane w prywatnym repozytorium.', error: message }[state];
}
$('gear').addEventListener('click', openSettings);
$('set-close').addEventListener('click', closeSettings);
$('set').addEventListener('click', ev => { if (ev.target === $('set')) closeSettings(); });
$('cam').addEventListener('click', ev => {
  if (canAsk()) return;
  ev.preventDefault();
  openSettings();
  $('s-ai').textContent = 'Żeby odczytywać paragony ze zdjęć, wpisz klucz API Claude.';
});
$('s-ai-form').addEventListener('submit', ev => {
  ev.preventDefault();
  const claudeKey = $('s-key').value.trim();
  saveSettings({ claudeKey, model: $('s-model').value });
  hasKey = !!claudeKey; sampleOff = false;
  $('s-ai').textContent = claudeKey ? 'Zapisano. Klucz sprawdzi się przy pierwszym wydatku.' : 'Bez klucza kategorie są dobierane według słów kluczowych.';
  render();
});
$('s-sync-form').addEventListener('submit', ev => {
  ev.preventDefault();
  const repo = $('s-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, '');
  $('s-repo').value = repo;
  const token = $('s-token').value.trim();
  if (!!repo !== !!token) { $('s-sync').textContent = 'Podaj i repozytorium, i token.'; return; }
  saveSettings({ repo, token });
  syncNow();
});
$('s-export').addEventListener('click', async () => {
  const file = new File([exportJSON()], `grosz-kopia-${today()}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
$('s-import').addEventListener('change', async () => {
  const f = $('s-import').files[0];
  $('s-import').value = '';
  if (!f) return;
  try {
    const n = importJSON(await f.text());
    $('s-copy').textContent = n ? `Wczytano ${n} ${plural(n, 'nowy wydatek', 'nowe wydatki', 'nowych wydatków')}.` : 'Wszystkie wydatki z tego pliku już tu są.';
  } catch (e) { $('s-copy').textContent = e.code === 'quota_exceeded' ? 'Brak miejsca w pamięci telefonu.' : e.message; }
});

ensureSubscription();
render();
syncNow();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
