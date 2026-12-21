import { useEffect, useRef, useState } from 'react';
import { SLOTS, type Recipe, type Slot } from '../types';
import { dayName, shortDate } from '../lib/dates';
import { askAssistant, describeApiError, type RecipeDraft } from '../lib/claude';
import { newId, upsertRecipe, useStore } from '../lib/store';
import { isSpeechSupported, SpeechSession } from '../lib/speech';
import { RecipeBody } from './Recipes';
import { addToPlan } from './PlanSheets';

const EXAMPLES = [
  'Weź z Cookidoo przepis na racuchy z jabłkami i dodaj na sobotę na śniadanie',
  'Zupa krem z dyni dla całej rodziny, łagodna dla 3-latka',
  'Szybka kolacja: tortilla z kurczakiem i warzywami',
  'Zdrowa przekąska dla Igora do przedszkola',
];

export type Target = { date: string; slot: Slot };
type PlanItem = { date: string; slot: Slot };

export function draftToRecipe(d: RecipeDraft): Recipe {
  return {
    id: newId(),
    updatedAt: Date.now(),
    name: d.name,
    emoji: d.emoji,
    description: d.description || undefined,
    source: d.source || undefined,
    servings: d.servings,
    prepMinutes: d.prepMinutes || undefined,
    ingredients: d.ingredients,
    steps: d.steps,
    nutrition: d.nutrition,
    kidNote: d.kidNote || undefined,
    slots: d.slots,
    aiNote: d.aiNote || undefined,
  };
}

const slotOf = (s: Slot) => SLOTS.find((x) => x.id === s)!;

type Props = {
  target: Target | null;
  clearTarget: () => void;
  onDone: (recipeId: string) => void;
  onEdit: (r: Recipe, plan: PlanItem[]) => void;
  goSettings: () => void;
};

export function AssistantView({ target, clearTarget, onDone, onEdit, goSettings }: Props) {
  const settings = useStore((s) => s.settings);
  const [text, setText] = useState('');
  const [web, setWeb] = useState(true);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState<Recipe | null>(null);
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [listening, setListening] = useState(false);
  const speech = useRef<SpeechSession | null>(null);

  useEffect(() => () => speech.current?.stop(), []);

  const run = async () => {
    setErr('');
    setDraft(null);
    let prompt = text.trim();
    if (target) prompt += `\n(Dodaj do planu: ${dayName(target.date)} ${target.date}, ${slotOf(target.slot).label.toLowerCase()}.)`;
    try {
      const d = await askAssistant(prompt, { apiKey: settings.apiKey, model: settings.model, web, onProgress: setBusy });
      const p = [...d.plan];
      if (target && !p.some((x) => x.date === target.date && x.slot === target.slot)) p.push(target);
      setDraft(draftToRecipe(d));
      setPlan(p);
    } catch (e) {
      setErr(describeApiError(e));
    } finally {
      setBusy('');
    }
  };

  const save = () => {
    if (!draft) return;
    upsertRecipe(draft);
    for (const p of plan) addToPlan(p.date, p.slot, { recipeId: draft.id });
    const id = draft.id;
    setDraft(null);
    setText('');
    clearTarget();
    onDone(id);
  };

  const toggleMic = () => {
    if (listening) {
      speech.current?.stop();
      return;
    }
    const base = text ? text + ' ' : '';
    try {
      const s = new SpeechSession('pl-PL', {
        onInterim: (t) => setText(base + t),
        onFinal: (t) => t && setText(base + t),
        onError: (m) => setErr(m),
        onEnd: () => setListening(false),
      });
      speech.current = s;
      s.start();
      setListening(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  if (draft) {
    return (
      <div className="content">
        <div className="header-row">
          <div className="title-big">Propozycja</div>
          <button className="pill" onClick={() => setDraft(null)}>
            Odrzuć
          </button>
        </div>
        <RecipeBody r={draft} />
        <div className="card">
          <div className="card-title">W planie</div>
          {plan.length === 0 && <div className="dim small">Nie dodaję do planu — możesz to zrobić później z przepisu albo z widoku tygodnia.</div>}
          {plan.map((p, i) => (
            <div key={i} className="kcal-line">
              <span>
                {slotOf(p.slot).icon} {dayName(p.date)}, {shortDate(p.date)} · {slotOf(p.slot).label}
              </span>
              <button className="link" onClick={() => setPlan(plan.filter((_, k) => k !== i))}>
                usuń
              </button>
            </div>
          ))}
        </div>
        <div className="stack">
          <button className="btn primary" onClick={save}>
            ✓ Zapisz przepis{plan.length ? ' i dodaj do planu' : ''}
          </button>
          <button
            className="btn"
            onClick={() => {
              onEdit(draft, plan);
              setDraft(null);
              clearTarget();
            }}
          >
            ✏️ Popraw przed zapisem
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      <div className="header-row">
        <div className="title-big">✨ Asystent</div>
      </div>
      <p className="dim">
        Napisz albo powiedz, co ugotować. Claude znajdzie przepis (np. na Cookidoo), sprawdzi składniki i kroki, policzy kalorie dla każdego z was i doda do planu.
      </p>

      {!settings.apiKey && (
        <div className="note err">
          Brak klucza API Claude.{' '}
          <button className="link" onClick={goSettings}>
            Wpisz go w Ustawieniach
          </button>
          .
        </div>
      )}

      {target && (
        <div className="target-pill">
          📅 Doda do: {dayName(target.date)}, {shortDate(target.date)} · {slotOf(target.slot).icon} {slotOf(target.slot).label}
          <button className="link" onClick={clearTarget}>
            ✕
          </button>
        </div>
      )}

      <div className="ask-box">
        <textarea
          className="input area"
          rows={4}
          placeholder="np. weź z Cookidoo przepis na racuchy z jabłkami i dodaj na sobotę na śniadanie"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!!busy}
        />
        {isSpeechSupported() && (
          <button className={`mic ${listening ? 'on' : ''}`} onClick={toggleMic} aria-label="Dyktuj" disabled={!!busy}>
            {listening ? '■' : '🎤'}
          </button>
        )}
      </div>

      <label className="toggle">
        <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} />
        <span>Szukaj w internecie (Cookidoo, blogi kulinarne)</span>
      </label>

      <button className="btn primary" disabled={!!busy || !text.trim() || !settings.apiKey} onClick={run}>
        {busy ? <span className="spinner-row"><span className="spinner" /> {busy}</span> : 'Przygotuj przepis'}
      </button>
      {busy && <p className="hint">Wyszukiwanie i czytanie stron może potrwać do minuty.</p>}
      {err && <div className="note err">{err}</div>}

      <div className="field-label">Przykłady</div>
      <div className="examples">
        {EXAMPLES.map((e) => (
          <button key={e} className="example" onClick={() => setText(e)} disabled={!!busy}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
