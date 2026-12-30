import { useState } from 'react';
import { addDays, dayShort, fromISO } from '../../src/lib/dates';
import { scheduleLabel, streakLabel, streaks, successRate } from './habits';
import { setDone } from './store';
import type { Data } from './types';
import { CheckButton, HabitIcon, Heatmap, longDate, tint } from './ui';

type Props = { data: Data; today: string; onOpen: (id: string) => void };

function Cards({ data, today, onOpen }: Props) {
  return (
    <ul className="cards">
      {data.habits.map((h) => {
        const dates = data.log[h.id] ?? [];
        const done = dates.includes(today);
        const s = streaks(h, dates, today);
        const rate = successRate(h, dates, today);
        return (
          <li key={h.id} className="card" style={tint(h.color)}>
            <div className={`card-head ${done ? 'done' : ''}`}>
              <button className="habit-main" onClick={() => onOpen(h.id)}>
                <span className="tile">
                  <HabitIcon name={h.icon} />
                </span>
                <span className="habit-text">
                  <span className="habit-name">{h.name}</span>
                  <span className="habit-sub">{scheduleLabel(h)}</span>
                </span>
              </button>
              <CheckButton habit={h} done={done} day={today} onToggle={() => setDone(h.id, today, !done)} />
            </div>
            <Heatmap dates={dates} today={today} />
            <p className="card-foot">
              <span>Seria: {streakLabel(h, s.current)}</span>
              <span>{rate === null ? 'Zacznij dziś' : `${rate}% w 30 dni`}</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Wszystkie nawyki w jednej tabeli z pięcioma ostatnimi dniami. */
function Recent({ data, today, onOpen }: Props) {
  const days = [-4, -3, -2, -1, 0].map((n) => addDays(today, n));
  return (
    <div className="recent">
      <div className="recent-head">
        <i />
        {days.map((d) => (
          <span key={d}>
            {dayShort(d)}
            <br />
            {fromISO(d).getDate()}
          </span>
        ))}
      </div>
      {data.habits.map((h) => (
        <div key={h.id} style={tint(h.color)}>
          <button className="habit-main" onClick={() => onOpen(h.id)}>
            <HabitIcon name={h.icon} size={20} />
            <span className="habit-name">{h.name}</span>
          </button>
          {days.map((d) => {
            const done = data.log[h.id]?.includes(d) ?? false;
            return (
              <button key={d} className="cell" role="checkbox" aria-checked={done} aria-label={`${h.name}, ${longDate(d)}`} onClick={() => setDone(h.id, d, !done)} />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Progress(props: Props) {
  const [view, setView] = useState<'cards' | 'recent'>('cards');
  if (!props.data.habits.length) return <p className="empty">Tu pojawi się siatka postępów, gdy dodasz nawyk.</p>;
  return (
    <>
      <div className="segments view">
        <button aria-pressed={view === 'cards'} onClick={() => setView('cards')}>
          Siatka
        </button>
        <button aria-pressed={view === 'recent'} onClick={() => setView('recent')}>
          Ostatnie 5 dni
        </button>
      </div>
      {view === 'cards' ? <Cards {...props} /> : <Recent {...props} />}
    </>
  );
}
