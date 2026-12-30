import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { addDays, dayName, fromISO, shortDate, weekDays, weekStart } from '../../src/lib/dates';
import { COLORS, DARK_COLORS, ICONS } from './look';
import type { Habit } from './types';

export const tint = (color: string) => ({ '--c': `light-dark(${color}, ${DARK_COLORS[COLORS.indexOf(color)] ?? color})` }) as CSSProperties;

/** Data do przeczytania, np. "Środa, 30 gru". */
export const longDate = (day: string) => `${dayName(day)}, ${shortDate(day)}`;

export function HabitIcon({ name, size = 24 }: { name: string; size?: number }) {
  const { icon: Icon } = ICONS[name] ?? ICONS.target;
  return <Icon size={size} aria-hidden />;
}

/** Okno na natywnym <dialog>: Escape i gest wstecz na Androidzie działają same. */
export function Sheet({ title, onClose, action, children }: { title: string; onClose: () => void; action?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-in">
        <header className="sheet-head">
          <button className="round" onClick={onClose} aria-label="Zamknij">
            <X size={22} />
          </button>
          <h2>{title}</h2>
          <div className="sheet-action">{action}</div>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}

export function CheckButton({ habit, done, day, onToggle }: { habit: Habit; done: boolean; day: string; onToggle: () => void }) {
  return (
    <button className="check" role="checkbox" aria-checked={done} aria-label={`${habit.name}, ${longDate(day)}`} onClick={onToggle}>
      <Check size={24} strokeWidth={3} aria-hidden />
    </button>
  );
}

export function Ring({ value, size, stroke, children }: { value: number; size: number; stroke: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="ring-bg" />
        {value > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="ring-fg" strokeDasharray={len} strokeDashoffset={len * (1 - Math.min(1, value))} />
        )}
      </svg>
      <span className="ring-in">{children}</span>
    </span>
  );
}

const WEEKS = 20;

/** Siatka jak w HabitKit: kolumna to tydzień, wiersz to dzień (od poniedziałku). */
export function Heatmap({ dates, today }: { dates: string[]; today: string }) {
  const done = new Set(dates);
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const count = dates.filter((d) => d >= first).length;
  const weeks = Array.from({ length: WEEKS }, (_, i) => weekDays(addDays(first, i * 7)));
  return (
    <div className="heat" role="img" aria-label={`Ostatnie ${WEEKS} tygodni: wykonane ${count} razy`}>
      {weeks.map((week, i) => {
        const newMonth = i > 0 && fromISO(week[0]).getMonth() !== fromISO(weeks[i - 1][0]).getMonth();
        return (
          <div key={week[0]} className="heat-week">
            <span className="heat-month">{newMonth ? shortDate(week[0]).split(' ')[1] : ''}</span>
            {week.map((d) => (
              <i key={d} className={`${done.has(d) ? 'on' : ''} ${d > today ? 'future' : ''} ${d === today ? 'now' : ''}`} />
            ))}
          </div>
        );
      })}
    </div>
  );
}
