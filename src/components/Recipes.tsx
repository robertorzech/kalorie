import { useMemo, useState } from 'react';
import { SLOTS, type Recipe, type Slot } from '../types';
import { today } from '../lib/dates';
import { activeMembers, r5 } from '../lib/nutrition';
import { addShopping, deleteRecipe, getState, newId, upsertRecipe, useStore } from '../lib/store';
import { askAssistant, describeApiError } from '../lib/claude';
import { FullScreen, NutritionTable, SlotPicker } from './ui';
import { addToPlan, PlanPickerSheet } from './PlanSheets';

export function emptyRecipe(): Recipe {
  return {
    id: newId(),
    updatedAt: Date.now(),
    name: '',
    emoji: '🍽️',
    servings: 4,
    ingredients: [],
    steps: [],
    nutrition: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
    slots: [],
  };
}

export function RecipesView({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const recipes = useStore((s) => s.data.recipes);
  const [q, setQ] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return Object.values(recipes)
      .filter((r) => !r.deleted)
      .filter((r) => !needle || r.name.toLowerCase().includes(needle) || r.ingredients.some((i) => i.name.toLowerCase().includes(needle)))
      .filter((r) => !slot || r.slots.includes(slot))
      .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }, [recipes, q, slot]);

  return (
    <div className="content">
      <div className="header-row">
        <div className="title-big">Przepisy</div>
        <button className="pill" onClick={onNew}>
          + Nowy
        </button>
      </div>
      <input className="input" placeholder="Szukaj po nazwie lub składniku…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        <button className={`chip ${!slot ? 'on' : ''}`} onClick={() => setSlot(null)}>
          Wszystkie
        </button>
        {SLOTS.map((s) => (
          <button key={s.id} className={`chip ${slot === s.id ? 'on' : ''}`} onClick={() => setSlot(slot === s.id ? null : s.id)}>
            {s.icon} {s.label}
          </button>
        ))}
      </div>
      {list.length === 0 && (
        <div className="empty">
          Brak przepisów. Dodaj własny (+ Nowy) albo poproś Asystenta AI, np. „weź z Cookidoo przepis na racuchy z jabłkami”.
        </div>
      )}
      <div className="recipe-list">
        {list.map((r) => (
          <button key={r.id} className="recipe-card" onClick={() => onOpen(r.id)}>
            <span className="recipe-emoji">{r.emoji || '🍽️'}</span>
            <span className="grow">
              <span className="recipe-name">{r.name}</span>
              <span className="dim small">
                {r5(r.nutrition.kcal)} kcal/porcja
                {r.prepMinutes ? ` · ${r.prepMinutes} min` : ''}
                {r.source ? ` · ${sourceLabel(r.source)}` : ''}
              </span>
            </span>
            <span className="dim">›</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function sourceLabel(src: string): string {
  try {
    return new URL(src).hostname.replace(/^www\./, '');
  } catch {
    return src;
  }
}

export function RecipeBody({ r }: { r: Recipe }) {
  const members = activeMembers(getState().data);
  const isUrl = /^https?:\/\//.test(r.source ?? '');
  return (
    <div className="stack">
      <div className="recipe-hero">
        <span className="hero-emoji">{r.emoji || '🍽️'}</span>
        <div>
          <div className="title-big">{r.name}</div>
          {r.description && <div className="dim">{r.description}</div>}
          <div className="dim small">
            {r.servings} porcj{r.servings === 1 ? 'a' : 'e'}
            {r.prepMinutes ? ` · ${r.prepMinutes} min` : ''}
            {r.slots.length > 0 && ' · ' + r.slots.map((s) => SLOTS.find((x) => x.id === s)!.label).join(', ')}
          </div>
          {r.source &&
            (isUrl ? (
              <a className="link small" href={r.source} target="_blank" rel="noreferrer">
                Źródło: {sourceLabel(r.source)} ↗
              </a>
            ) : (
              <div className="dim small">Źródło: {r.source}</div>
            ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Wartości odżywcze</div>
        <NutritionTable n={r.nutrition} members={members} />
        <div className="hint">B = białko, W = węglowodany, T = tłuszcz (g). Szacunek.</div>
      </div>

      {r.kidNote && (
        <div className="note kid">
          <b>👦 Dla Igora:</b> {r.kidNote}
        </div>
      )}

      {r.ingredients.length > 0 && (
        <div className="card">
          <div className="card-title">Składniki ({r.servings} porcje)</div>
          <ul className="ingredients">
            {r.ingredients.map((i, k) => (
              <li key={k}>
                <span>{i.name}</span>
                <span className="dim">{i.amount}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.steps.length > 0 && (
        <div className="card">
          <div className="card-title">Przygotowanie</div>
          <ol className="steps">
            {r.steps.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ol>
        </div>
      )}

      {r.aiNote && (
        <div className="note">
          <b>✨ Uwagi AI:</b> {r.aiNote}
        </div>
      )}
    </div>
  );
}

export function RecipeDetail({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (r: Recipe) => void }) {
  const r = useStore((s) => s.data.recipes[id]);
  const [planning, setPlanning] = useState(false);
  const [added, setAdded] = useState('');
  if (!r || r.deleted) return null;
  return (
    <FullScreen
      title=""
      onClose={onClose}
      actions={
        <button className="pill" onClick={() => onEdit(r)}>
          Edytuj
        </button>
      }
    >
      <RecipeBody r={r} />
      {added && <div className="note ok">{added}</div>}
      <div className="stack">
        <button className="btn primary" onClick={() => setPlanning(true)}>
          📅 Dodaj do planu
        </button>
        {r.ingredients.length > 0 && (
          <button
            className="btn"
            onClick={() => {
              addShopping(r.ingredients.map((i) => ({ name: i.name, qty: i.amount, recipeId: r.id })));
              setAdded(`🛒 Dodano do listy zakupów: ${r.ingredients.length} poz.`);
            }}
          >
            🛒 Dodaj składniki do zakupów
          </button>
        )}
        <button
          className="btn danger"
          onClick={() => {
            if (confirm(`Usunąć przepis „${r.name}”?`)) {
              deleteRecipe(r.id);
              onClose();
            }
          }}
        >
          Usuń przepis
        </button>
      </div>
      {planning && (
        <PlanPickerSheet
          title={`Dodaj: ${r.name}`}
          initialDate={today()}
          initialSlot={r.slots[0] ?? 'obiad'}
          onClose={() => setPlanning(false)}
          onPick={(date, slot, who) => {
            addToPlan(date, slot, { recipeId: r.id, memberIds: who });
            setPlanning(false);
            setAdded(`Dodano do planu ✓`);
          }}
        />
      )}
    </FullScreen>
  );
}

// ---------- edytor ----------

const ingToText = (r: Recipe) => r.ingredients.map((i) => (i.amount ? `${i.name} — ${i.amount}` : i.name)).join('\n');
const textToIng = (t: string) =>
  t
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*?)\s+[—–-]\s+(.*)$/);
      return m ? { name: m[1].trim(), amount: m[2].trim() } : { name: l, amount: '' };
    });

export function RecipeEditor({ initial, onClose, onSaved }: { initial: Recipe; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useStore((s) => s.settings);
  const [r, setR] = useState<Recipe>(initial);
  const [ing, setIng] = useState(ingToText(initial));
  const [steps, setSteps] = useState(initial.steps.join('\n'));
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const set = (patch: Partial<Recipe>) => setR({ ...r, ...patch });
  const setN = (k: keyof Recipe['nutrition'], v: string) => set({ nutrition: { ...r.nutrition, [k]: Number(v.replace(',', '.')) || 0 } });

  const estimate = async () => {
    setErr('');
    try {
      const prompt =
        `Policz wartości odżywcze i uzupełnij przepis (nie szukaj w internecie). Zachowaj nazwę i składniki.\n` +
        `Nazwa: ${r.name}\nPorcje: ${r.servings}\nSkładniki:\n${ing}\nKroki:\n${steps}`;
      const d = await askAssistant(prompt, { apiKey: settings.apiKey, model: settings.model, web: false, onProgress: setBusy });
      setR((cur) => ({
        ...cur,
        nutrition: d.nutrition,
        kidNote: cur.kidNote || d.kidNote,
        emoji: cur.emoji && cur.emoji !== '🍽️' ? cur.emoji : d.emoji,
        slots: cur.slots.length ? cur.slots : d.slots,
        prepMinutes: cur.prepMinutes || d.prepMinutes,
        aiNote: d.aiNote || cur.aiNote,
      }));
      if (!ing.trim() && d.ingredients.length) setIng(d.ingredients.map((i) => `${i.name} — ${i.amount}`).join('\n'));
      if (!steps.trim() && d.steps.length) setSteps(d.steps.join('\n'));
    } catch (e) {
      setErr(describeApiError(e));
    } finally {
      setBusy('');
    }
  };

  const save = () => {
    if (!r.name.trim()) {
      setErr('Podaj nazwę.');
      return;
    }
    upsertRecipe({
      ...r,
      name: r.name.trim(),
      ingredients: textToIng(ing),
      steps: steps.split('\n').map((s) => s.trim()).filter(Boolean),
    });
    onSaved(r.id);
  };

  return (
    <FullScreen
      title={initial.name ? 'Edytuj przepis' : 'Nowy przepis'}
      onClose={onClose}
      actions={
        <button className="pill accent" onClick={save}>
          Zapisz
        </button>
      }
    >
      <div className="stack">
        <div className="row gap8">
          <input className="input emoji-input" value={r.emoji ?? ''} onChange={(e) => set({ emoji: e.target.value })} aria-label="Emoji" />
          <input className="input grow" placeholder="Nazwa dania" value={r.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <input className="input" placeholder="Krótki opis (opcjonalnie)" value={r.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        <div className="row gap8">
          <label className="mini-field">
            Porcje
            <input className="input" inputMode="decimal" value={r.servings} onChange={(e) => set({ servings: Number(e.target.value) || 1 })} />
          </label>
          <label className="mini-field">
            Czas (min)
            <input className="input" inputMode="numeric" value={r.prepMinutes ?? ''} onChange={(e) => set({ prepMinutes: Number(e.target.value) || undefined })} />
          </label>
        </div>
        <div className="field-label">Pasuje na</div>
        <SlotPicker multi value={r.slots} onChange={(v) => set({ slots: v })} />

        <div className="field-label">Składniki (każdy w nowej linii, „nazwa — ilość”)</div>
        <textarea className="input area" rows={6} value={ing} onChange={(e) => setIng(e.target.value)} placeholder={'mąka pszenna — 250 g\njabłka — 2 szt.'} />

        <div className="field-label">Kroki (każdy w nowej linii)</div>
        <textarea className="input area" rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} />

        <div className="field-label">Wartości na 1 porcję dorosłego</div>
        <div className="nutri-grid">
          {(
            [
              ['kcal', 'kcal'],
              ['protein_g', 'Białko g'],
              ['carbs_g', 'Węgl. g'],
              ['fat_g', 'Tłuszcz g'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="mini-field">
              {label}
              <input className="input" inputMode="decimal" value={r.nutrition[k] || ''} onChange={(e) => setN(k, e.target.value)} />
            </label>
          ))}
        </div>
        <button className="btn" onClick={estimate} disabled={!!busy || !r.name.trim()}>
          {busy || '✨ Policz kalorie z AI'}
        </button>
        {!settings.apiKey && <p className="hint">Do liczenia przez AI potrzebny jest klucz API (Ustawienia).</p>}

        <div className="field-label">Uwagi dla Igora (3 lata)</div>
        <textarea className="input area" rows={2} value={r.kidNote ?? ''} onChange={(e) => set({ kidNote: e.target.value })} />
        <div className="field-label">Źródło (link lub nazwa)</div>
        <input className="input" value={r.source ?? ''} onChange={(e) => set({ source: e.target.value })} placeholder="https://cookidoo.pl/…" />
        {err && <div className="note err">{err}</div>}
        <button className="btn primary" onClick={save}>
          Zapisz przepis
        </button>
      </div>
    </FullScreen>
  );
}
