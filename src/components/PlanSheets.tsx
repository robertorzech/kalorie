import { useMemo, useState } from 'react';
import { SLOTS, type Slot } from '../types';
import { addDays, dayName, shortDate } from '../lib/dates';
import { activeMembers, eatsIt, entriesFor, entryNutrition, entryTitle, r5, scale } from '../lib/nutrition';
import { deleteEntry, getState, newId, upsertEntry, useStore } from '../lib/store';
import { MemberPicker, Sheet, SlotPicker } from './ui';

const slotLabel = (s: Slot) => SLOTS.find((x) => x.id === s)!;

function nextOrder(date: string, slot: Slot) {
  const list = entriesFor(getState().data, date).filter((e) => e.slot === slot);
  return list.length ? Math.max(...list.map((e) => e.order)) + 1 : 0;
}

export function addToPlan(date: string, slot: Slot, payload: { recipeId?: string; text?: string; kcal?: number; memberIds?: string[] }) {
  upsertEntry({
    id: newId(),
    updatedAt: Date.now(),
    date,
    slot,
    order: nextOrder(date, slot),
    recipeId: payload.recipeId,
    text: payload.text,
    nutrition: payload.kcal ? { kcal: payload.kcal, protein_g: 0, carbs_g: 0, fat_g: 0 } : undefined,
    memberIds: payload.memberIds,
  });
}

type AddProps = {
  date: string;
  slot: Slot;
  onClose: () => void;
  onAskAI: (date: string, slot: Slot) => void;
  onNewRecipe: () => void;
};

export function AddMealSheet({ date, slot: initialSlot, onClose, onAskAI, onNewRecipe }: AddProps) {
  const data = useStore((s) => s.data);
  const members = useMemo(() => activeMembers(data), [data]);
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [mode, setMode] = useState<'list' | 'text'>('list');
  const [q, setQ] = useState('');
  const [who, setWho] = useState<string[] | undefined>(undefined);
  const [text, setText] = useState('');
  const [kcal, setKcal] = useState('');

  const recipes = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // Ile razy przepis był w planie — popularne wyżej.
    const used = new Map<string, number>();
    for (const e of Object.values(data.plan)) if (!e.deleted && e.recipeId) used.set(e.recipeId, (used.get(e.recipeId) ?? 0) + 1);
    return Object.values(data.recipes)
      .filter((r) => !r.deleted && (!needle || r.name.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const sa = a.slots.includes(slot) ? 1 : 0;
        const sb = b.slots.includes(slot) ? 1 : 0;
        return sb - sa || (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'pl');
      });
  }, [data, q, slot]);

  const pick = (recipeId: string) => {
    addToPlan(date, slot, { recipeId, memberIds: who });
    onClose();
  };

  const s = slotLabel(slot);
  return (
    <Sheet title={`${dayName(date)}, ${shortDate(date)} · ${s.icon} ${s.label}`} onClose={onClose}>
      <SlotPicker value={[slot]} onChange={(v) => setSlot(v[0])} />
      <div className="field-label">Dla kogo</div>
      <MemberPicker members={members} value={who} onChange={setWho} />

      <div className="seg">
        <button className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')}>
          📖 Z przepisów
        </button>
        <button className={mode === 'text' ? 'on' : ''} onClick={() => setMode('text')}>
          ✏️ Wpisz
        </button>
        <button onClick={() => onAskAI(date, slot)}>✨ AI</button>
      </div>

      {mode === 'list' && (
        <>
          <input className="input" placeholder="Szukaj przepisu…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="pick-list">
            {recipes.length === 0 && (
              <div className="empty">
                Brak przepisów{q ? ' pasujących do wyszukiwania' : ''}.
                <br />
                <button className="link" onClick={() => onAskAI(date, slot)}>
                  ✨ Poproś AI o przepis
                </button>{' '}
                albo{' '}
                <button className="link" onClick={onNewRecipe}>
                  dodaj własny
                </button>
              </div>
            )}
            {recipes.map((r) => (
              <button key={r.id} className="pick-item" onClick={() => pick(r.id)}>
                <span className="meal-emoji">{r.emoji || '🍽️'}</span>
                <span className="grow">
                  <span className="pick-name">{r.name}</span>
                  <span className="dim small">
                    {r.slots.map((x) => slotLabel(x).icon).join(' ')} {r.prepMinutes ? `· ${r.prepMinutes} min` : ''}
                  </span>
                </span>
                <span className="meal-kcal">{r5(r.nutrition.kcal)} kcal</span>
              </button>
            ))}
          </div>
        </>
      )}

      {mode === 'text' && (
        <div className="stack">
          <input className="input" placeholder="np. jogurt naturalny + banan" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <input
            className="input"
            inputMode="numeric"
            placeholder="kcal na porcję dorosłego (opcjonalnie)"
            value={kcal}
            onChange={(e) => setKcal(e.target.value.replace(/[^\d]/g, ''))}
          />
          <button
            className="btn primary"
            disabled={!text.trim()}
            onClick={() => {
              addToPlan(date, slot, { text: text.trim(), kcal: Number(kcal) || undefined, memberIds: who });
              onClose();
            }}
          >
            Dodaj do planu
          </button>
          <p className="hint">Szybki wpis bez przepisu. Pełny przepis z kaloriami najłatwiej dodać przez ✨ AI.</p>
        </div>
      )}
    </Sheet>
  );
}

type EntryProps = { id: string; onClose: () => void; onOpenRecipe: (id: string) => void };

export function EntrySheet({ id, onClose, onOpenRecipe }: EntryProps) {
  const data = useStore((s) => s.data);
  const entry = data.plan[id];
  const members = useMemo(() => activeMembers(data), [data]);
  if (!entry || entry.deleted) return null;
  const { emoji, name } = entryTitle(entry, data.recipes);
  const n = entryNutrition(entry, data.recipes);
  const s = slotLabel(entry.slot);

  const move = (patch: Partial<typeof entry>) => upsertEntry({ ...entry, ...patch });
  const copyTo = (date: string) => {
    addToPlan(date, entry.slot, { recipeId: entry.recipeId, text: entry.text, kcal: entry.nutrition?.kcal, memberIds: entry.memberIds });
    onClose();
  };

  return (
    <Sheet
      title={
        <>
          {emoji} {name}
        </>
      }
      onClose={onClose}
    >
      <div className="dim small">
        {dayName(entry.date)}, {shortDate(entry.date)} · {s.icon} {s.label}
      </div>

      {n ? (
        <div className="kcal-list">
          {members
            .filter((m) => eatsIt(entry, m.id))
            .map((m) => (
              <div key={m.id} className="kcal-line">
                <span>
                  {m.emoji} {m.name}
                </span>
                <span className="strong">{r5(scale(n, m.portion).kcal)} kcal</span>
              </div>
            ))}
        </div>
      ) : (
        <p className="hint">Brak informacji o kaloriach.</p>
      )}

      {entry.recipeId && data.recipes[entry.recipeId] && !data.recipes[entry.recipeId].deleted && (
        <button className="btn primary" onClick={() => onOpenRecipe(entry.recipeId!)}>
          📖 Otwórz przepis
        </button>
      )}

      <div className="field-label">Dla kogo</div>
      <MemberPicker members={members} value={entry.memberIds} onChange={(v) => move({ memberIds: v })} />

      <div className="field-label">Posiłek</div>
      <SlotPicker value={[entry.slot]} onChange={(v) => move({ slot: v[0] })} />

      <div className="field-label">Dzień</div>
      <div className="row gap8">
        <button className="btn" onClick={() => move({ date: addDays(entry.date, -1) })}>
          ‹ Dzień wcześniej
        </button>
        <button className="btn" onClick={() => move({ date: addDays(entry.date, 1) })}>
          Dzień później ›
        </button>
      </div>
      <div className="row gap8">
        <button className="btn" onClick={() => copyTo(addDays(entry.date, 1))}>
          ⧉ Powtórz jutro
        </button>
        <button className="btn" onClick={() => copyTo(addDays(entry.date, 7))}>
          ⧉ Za tydzień
        </button>
      </div>

      <button
        className="btn danger"
        onClick={() => {
          deleteEntry(entry.id);
          onClose();
        }}
      >
        Usuń z planu
      </button>
    </Sheet>
  );
}

/** Wybór dnia i posiłku (np. "Dodaj do planu" z ekranu przepisu). */
export function PlanPickerSheet({ title, initialDate, initialSlot, onPick, onClose }: { title: string; initialDate: string; initialSlot: Slot; onPick: (date: string, slot: Slot, who?: string[]) => void; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const members = useMemo(() => activeMembers(data), [data]);
  const [date, setDate] = useState(initialDate);
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [who, setWho] = useState<string[] | undefined>();
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="field-label">Dzień</div>
      <div className="row gap8 center">
        <button className="icon-btn" onClick={() => setDate(addDays(date, -1))}>
          ‹
        </button>
        <div className="grow center-text strong">
          {dayName(date)}, {shortDate(date)}
        </div>
        <button className="icon-btn" onClick={() => setDate(addDays(date, 1))}>
          ›
        </button>
      </div>
      <div className="field-label">Posiłek</div>
      <SlotPicker value={[slot]} onChange={(v) => setSlot(v[0])} />
      <div className="field-label">Dla kogo</div>
      <MemberPicker members={members} value={who} onChange={setWho} />
      <button className="btn primary" onClick={() => onPick(date, slot, who)}>
        Dodaj do planu
      </button>
    </Sheet>
  );
}
