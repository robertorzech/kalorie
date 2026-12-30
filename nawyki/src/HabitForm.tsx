import { useState, type FormEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { scheduleLabel } from './habits';
import { COLOR_NAMES, COLORS, ICONS } from './look';
import { deleteHabit, saveHabit } from './store';
import type { Habit } from './types';
import { HabitIcon, Sheet, tint } from './ui';

function Stepper({ label, value, min, max, step = 1, text, onChange }: { label: string; value: number; min: number; max: number; step?: number; text: string; onChange: (v: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className="round" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label="Mniej">
        <Minus size={20} />
      </button>
      <output>{text}</output>
      <button type="button" className="round" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label="Więcej">
        <Plus size={20} />
      </button>
    </div>
  );
}

type Props = { initial: Habit; isNew: boolean; onClose: () => void; onSaved: () => void; onDeleted: () => void };

export function HabitForm({ initial, isNew, onClose, onSaved, onDeleted }: Props) {
  const [h, setH] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const patch = (p: Partial<Habit>) => setH((x) => ({ ...x, ...p }));
  const s = h.schedule;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = h.name.trim();
    if (!name) return;
    saveHabit({ ...h, name });
    onSaved();
  };

  return (
    <Sheet title={isNew ? 'Nowy nawyk' : 'Edytuj nawyk'} onClose={onClose}>
      <form className="form" style={tint(h.color)} onSubmit={submit}>
        <div className="name-row">
          <span className="tile">
            <HabitIcon name={h.icon} />
          </span>
          <input id="habit-name" aria-label="Nazwa nawyku" placeholder="Nazwa, np. Spacer" value={h.name} maxLength={60} required autoFocus={isNew} onChange={(e) => patch({ name: e.target.value })} />
        </div>

        <fieldset>
          <legend>Jak często</legend>
          <div className="segments">
            <button type="button" aria-pressed={s.type === 'daily'} onClick={() => s.type !== 'daily' && patch({ schedule: { type: 'daily', every: 1 } })}>
              Dzienny
            </button>
            <button type="button" aria-pressed={s.type === 'weekly'} onClick={() => s.type !== 'weekly' && patch({ schedule: { type: 'weekly', times: 3 } })}>
              Tygodniowy
            </button>
          </div>
          {s.type === 'daily' ? (
            <Stepper label="Powtarzaj" value={s.every} min={1} max={30} text={scheduleLabel({ schedule: s, minutes: 0 })} onChange={(every) => patch({ schedule: { type: 'daily', every } })} />
          ) : (
            <Stepper label="Cel" value={s.times} min={1} max={7} text={scheduleLabel({ schedule: s, minutes: 0 })} onChange={(times) => patch({ schedule: { type: 'weekly', times } })} />
          )}
          <Stepper label="Czas" value={h.minutes} min={0} max={600} step={5} text={h.minutes ? `${h.minutes} min` : 'Bez czasu'} onChange={(minutes) => patch({ minutes })} />
        </fieldset>

        <fieldset>
          <legend>Kolor</legend>
          <div className="swatches">
            {COLORS.map((c, i) => (
              <button type="button" key={c} style={tint(c)} aria-label={COLOR_NAMES[i]} aria-pressed={h.color === c} onClick={() => patch({ color: c })} />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Ikona</legend>
          <div className="icons">
            {Object.entries(ICONS).map(([id, { label }]) => (
              <button type="button" key={id} aria-label={label} title={label} aria-pressed={h.icon === id} onClick={() => patch({ icon: id })}>
                <HabitIcon name={id} />
              </button>
            ))}
          </div>
        </fieldset>

        <button className="btn primary" disabled={!h.name.trim()}>
          {isNew ? 'Dodaj nawyk' : 'Zapisz'}
        </button>
        {!isNew &&
          (confirming ? (
            <div className="confirm">
              <p>Usunąć „{initial.name}” razem z całą historią? Tego nie da się cofnąć.</p>
              <button type="button" className="btn" onClick={() => setConfirming(false)}>
                Zostaw
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  deleteHabit(h.id);
                  onDeleted();
                }}
              >
                Usuń na stałe
              </button>
            </div>
          ) : (
            <button type="button" className="btn quiet" onClick={() => setConfirming(true)}>
              Usuń nawyk
            </button>
          ))}
      </form>
    </Sheet>
  );
}
