import { useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Play } from 'lucide-react';
import { addDays, dayShort, fromISO, weekDays, weekStart } from '../../src/lib/dates';
import { countInWeek, isDue, lastBefore, plural, relativeDay, scheduleLabel, streakLabel, streaks } from './habits';
import { setDone, startTimer } from './store';
import type { Data, Habit, Timer } from './types';
import { CheckButton, HabitIcon, longDate, Ring, tint } from './ui';

type Props = { data: Data; timer: Timer | null; today: string; onOpen: (id: string) => void; onTimer: () => void; onAdd: () => void };

export function Today({ data, timer, today, onOpen, onTimer, onAdd }: Props) {
  // null = dziś, dzięki czemu po północy widok sam przechodzi na nowy dzień.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const pick = (d: string) => setPicked(d >= today ? null : d);

  const { habits } = data;
  const datesOf = (h: Habit) => data.log[h.id] ?? [];
  const isDone = (h: Habit, d: string) => datesOf(h).includes(d);

  const progress = (d: string) => {
    const planned = habits.filter((h) => isDone(h, d) || isDue(h, datesOf(h), d));
    return planned.length ? planned.filter((h) => isDone(h, d)).length / planned.length : 0;
  };

  const daily = habits.filter((h) => h.schedule.type === 'daily' && (isDone(h, day) || isDue(h, datesOf(h), day)));
  const weekly = habits.filter((h) => h.schedule.type === 'weekly');
  const resting = habits.filter((h) => h.schedule.type === 'daily' && !daily.includes(h));
  const left = daily.filter((h) => !isDone(h, day)).length;

  const week = weekDays(weekStart(day));
  const sameWeek = week.includes(today);

  const row = (h: Habit) => {
    const dates = datesOf(h);
    const done = dates.includes(day);
    const streak = streaks(h, dates, today).current;
    const inWeek = countInWeek(dates, day);
    const last = lastBefore(dates, day);
    const rests = resting.includes(h) && last && h.schedule.type === 'daily';
    return (
      <li key={h.id} className={`habit ${done ? 'done' : ''} ${rests ? 'rests' : ''}`} style={tint(h.color)}>
        <button className="habit-main" onClick={() => onOpen(h.id)}>
          <span className="tile">
            <HabitIcon name={h.icon} />
          </span>
          <span className="habit-text">
            <span className="habit-name">{h.name}</span>
            <span className="habit-sub">
              {h.schedule.type === 'weekly'
                ? `${h.minutes ? `${h.minutes} min, ` : ''}${inWeek} z ${h.schedule.times} ${sameWeek ? 'w tym tygodniu' : 'w tamtym tygodniu'}`
                : rests
                  ? `Następny raz: ${relativeDay(addDays(last, h.schedule.every), today)}`
                  : scheduleLabel(h)}
              {streak > 1 && (
                <span className="flame" title="Obecna seria">
                  <Flame size={14} aria-hidden /> {streakLabel(h, streak)}
                </span>
              )}
            </span>
            {h.schedule.type === 'weekly' && (
              <span className="bars" aria-hidden>
                {Array.from({ length: h.schedule.times }, (_, i) => (
                  <i key={i} className={i < inWeek ? 'on' : ''} />
                ))}
              </span>
            )}
          </span>
        </button>
        {h.minutes > 0 && !done && !rests && day === today && !timer && (
          <button
            className="round play"
            aria-label={`Włącz minutnik: ${h.name}, ${h.minutes} min`}
            onClick={() => {
              startTimer(h, day);
              onTimer();
            }}
          >
            <Play size={20} aria-hidden />
          </button>
        )}
        <CheckButton habit={h} done={done} day={day} onToggle={() => setDone(h.id, day, !done)} />
      </li>
    );
  };

  return (
    <>
      <nav className="strip" aria-label="Wybór dnia">
        <button className="strip-nav" onClick={() => pick(addDays(day, -7))} aria-label="Poprzedni tydzień">
          <ChevronLeft size={20} />
        </button>
        {week.map((d) => (
          <button key={d} className={`day ${d === today ? 'today' : ''}`} aria-pressed={d === day} aria-label={longDate(d)} disabled={d > today} onClick={() => pick(d)}>
            <span>{dayShort(d)}</span>
            <Ring value={d > today ? 0 : progress(d)} size={36} stroke={3}>
              {fromISO(d).getDate()}
            </Ring>
          </button>
        ))}
        <button className="strip-nav" onClick={() => pick(addDays(day, 7))} disabled={week[6] >= today} aria-label="Następny tydzień">
          <ChevronRight size={20} />
        </button>
      </nav>

      {picked && (
        <p className="past">
          <span>Odhaczasz: {longDate(day)}</span>
          <button onClick={() => setPicked(null)}>Wróć do dziś</button>
        </p>
      )}

      {habits.length === 0 ? (
        <div className="empty">
          <h2>Nie masz jeszcze nawyków</h2>
          <p>Dodaj pierwszy: dzienny albo na kilka razy w tygodniu.</p>
          <button className="btn primary" onClick={onAdd}>
            Dodaj nawyk
          </button>
        </div>
      ) : (
        <>
          {daily.length > 0 && (
            <section>
              <h2>
                Dzienne
                <small>{left === 0 ? 'Wszystko zrobione' : `${plural(left, 'Został', 'Zostały', 'Zostało')} ${left}`}</small>
              </h2>
              <ul>{daily.map(row)}</ul>
            </section>
          )}
          {weekly.length > 0 && (
            <section>
              <h2>Tygodniowe</h2>
              <ul>{weekly.map(row)}</ul>
            </section>
          )}
          {resting.length > 0 && (
            <section>
              <h2>{picked ? 'Wolne tego dnia' : 'Dziś wolne'}</h2>
              <ul>{resting.map(row)}</ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
