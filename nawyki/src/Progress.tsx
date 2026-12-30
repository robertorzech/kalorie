import { scheduleLabel, streakLabel, streaks, successRate } from './habits';
import { setDone } from './store';
import type { Data } from './types';
import { CheckButton, HabitIcon, Heatmap, tint } from './ui';

export function Progress({ data, today, onOpen }: { data: Data; today: string; onOpen: (id: string) => void }) {
  if (!data.habits.length) return <p className="empty">Tu pojawi się siatka postępów, gdy dodasz nawyk.</p>;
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
