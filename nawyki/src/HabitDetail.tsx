import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Play } from 'lucide-react';
import { addDays, fromISO, toISO, weekDays, weekStart } from '../../src/lib/dates';
import { scheduleLabel, streakLabel, streaks, successRate } from './habits';
import { setDone, startTimer } from './store';
import type { Habit, Timer } from './types';
import { HabitIcon, Heatmap, longDate, Sheet, tint } from './ui';

type Props = { habit: Habit; dates: string[]; timer: Timer | null; today: string; onClose: () => void; onEdit: () => void; onTimer: () => void };

export function HabitDetail({ habit, dates, timer, today, onClose, onEdit, onTimer }: Props) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const s = streaks(habit, dates, today);
  const rate = successRate(habit, dates, today);

  const first = `${month}-01`;
  const start = weekStart(first);
  const weeks = Array.from({ length: 6 }, (_, i) => weekDays(addDays(start, i * 7))).filter((w) => w.some((d) => d.startsWith(month)));
  const shift = (n: number) => {
    const d = fromISO(first);
    d.setMonth(d.getMonth() + n);
    setMonth(toISO(d).slice(0, 7));
  };

  return (
    <Sheet
      title={habit.name}
      onClose={onClose}
      action={
        <button className="round" onClick={onEdit} aria-label="Edytuj nawyk">
          <Pencil size={20} />
        </button>
      }
    >
      <div className="detail" style={tint(habit.color)}>
        <div className="hero">
          <HabitIcon name={habit.icon} size={40} />
          <p>{scheduleLabel(habit)}</p>
          {habit.minutes > 0 && !timer && !dates.includes(today) && (
            <button
              className="btn"
              onClick={() => {
                startTimer(habit, today);
                onTimer();
              }}
            >
              <Play size={18} aria-hidden /> Zacznij {habit.minutes} min
            </button>
          )}
        </div>

        <dl className="stats">
          <div>
            <dt>Obecna seria</dt>
            <dd>{streakLabel(habit, s.current)}</dd>
          </div>
          <div>
            <dt>Najlepsza seria</dt>
            <dd>{streakLabel(habit, s.best)}</dd>
          </div>
          <div>
            <dt>Ostatnie 30 dni</dt>
            <dd>{rate === null ? '–' : `${rate}%`}</dd>
          </div>
          <div>
            <dt>Łącznie</dt>
            <dd>
              {dates.length}
              {habit.minutes > 0 && dates.length > 0 && <small> ({((dates.length * habit.minutes) / 60).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} h)</small>}
            </dd>
          </div>
        </dl>

        <div className="cal">
          <div className="cal-head">
            <button className="round" onClick={() => shift(-1)} aria-label="Poprzedni miesiąc">
              <ChevronLeft size={20} />
            </button>
            <h3>{fromISO(first).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</h3>
            <button className="round" onClick={() => shift(1)} disabled={month >= today.slice(0, 7)} aria-label="Następny miesiąc">
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="cal-grid">
            {['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {weeks.flat().map((d) =>
              d.startsWith(month) ? (
                <button
                  key={d}
                  className={d === today ? 'now' : ''}
                  aria-pressed={dates.includes(d)}
                  aria-label={longDate(d)}
                  disabled={d > today}
                  onClick={() => setDone(habit.id, d, !dates.includes(d))}
                >
                  {fromISO(d).getDate()}
                </button>
              ) : (
                <i key={d} />
              ),
            )}
          </div>
          <p className="note">Dotknij dnia, żeby go odhaczyć albo cofnąć.</p>
        </div>

        <Heatmap dates={dates} today={today} />
      </div>
    </Sheet>
  );
}
