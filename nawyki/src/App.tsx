import { useEffect, useState } from 'react';
import { CalendarCheck, LayoutGrid, Plus, Settings as Cog } from 'lucide-react';
import { today as todayISO } from '../../src/lib/dates';
import { HabitDetail } from './HabitDetail';
import { HabitForm } from './HabitForm';
import { COLORS } from './look';
import { Progress } from './Progress';
import { Settings } from './Settings';
import { finishTimerIfElapsed, timerLeft, useStore } from './store';
import { clock, TimerSheet } from './TimerSheet';
import { Today } from './Today';
import type { Habit } from './types';
import { HabitIcon, longDate, tint } from './ui';

const TABS = [
  { id: 'today', label: 'Dziś', icon: CalendarCheck },
  { id: 'progress', label: 'Postępy', icon: LayoutGrid },
  { id: 'settings', label: 'Ustawienia', icon: Cog },
] as const;

type Open = { view: 'detail'; id: string } | { view: 'form'; habit: Habit; isNew: boolean } | { view: 'timer' } | null;

export default function App() {
  const { data, timer, saveError } = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('today');
  const [open, setOpen] = useState<Open>(null);
  const [today, setToday] = useState(todayISO);
  const [, tick] = useState(0);
  const running = timer !== null && timer.endsAt !== null;

  // Zegar: nowy dzień po północy, a przy działającym minutniku odliczanie co pół sekundy.
  useEffect(() => {
    const beat = () => {
      setToday(todayISO());
      if (finishTimerIfElapsed()) navigator.vibrate?.([200, 100, 200]);
      if (running) tick((n) => n + 1);
    };
    beat();
    const id = setInterval(beat, running ? 500 : 30_000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [running]);

  const add = () =>
    setOpen({
      view: 'form',
      isNew: true,
      habit: {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: '',
        icon: 'target',
        color: COLORS.find((c) => !data.habits.some((h) => h.color === c)) ?? COLORS[0],
        schedule: { type: 'daily', every: 1 },
        minutes: 0,
        createdAt: today,
      },
    });
  const close = () => setOpen(null);
  const detail = open?.view === 'detail' ? data.habits.find((h) => h.id === open.id) : undefined;
  const timed = timer ? data.habits.find((h) => h.id === timer.habitId) : undefined;

  return (
    <div className="app">
      <main>
        <header className="top">
          <div>
            <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
            {tab === 'today' && <p>{longDate(today)}</p>}
          </div>
          {tab !== 'settings' && (
            <button className="round add" onClick={add} aria-label="Dodaj nawyk">
              <Plus size={24} />
            </button>
          )}
        </header>
        {saveError && (
          <p className="alert" role="alert">
            Nie udało się zapisać zmian na urządzeniu. Zapisz kopię w Ustawieniach i zwolnij miejsce.
          </p>
        )}
        {tab === 'today' && (
          <Today data={data} timer={timer} today={today} onOpen={(id) => setOpen({ view: 'detail', id })} onTimer={() => setOpen({ view: 'timer' })} onAdd={add} />
        )}
        {tab === 'progress' && <Progress data={data} today={today} onOpen={(id) => setOpen({ view: 'detail', id })} />}
        {tab === 'settings' && <Settings />}
      </main>

      {timer && timed && (
        <button className="timer-bar" style={tint(timed.color)} onClick={() => setOpen({ view: 'timer' })}>
          <HabitIcon name={timed.icon} size={20} />
          <span>{timed.name}</span>
          <b>{running ? clock(timerLeft(timer)) : `Pauza ${clock(timerLeft(timer))}`}</b>
        </button>
      )}

      <nav className="tabs">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <Icon size={24} aria-hidden />
            {label}
          </button>
        ))}
      </nav>

      {detail && (
        <HabitDetail
          key="detail"
          habit={detail}
          dates={data.log[detail.id] ?? []}
          timer={timer}
          today={today}
          onClose={close}
          onEdit={() => setOpen({ view: 'form', habit: detail, isNew: false })}
          onTimer={() => setOpen({ view: 'timer' })}
        />
      )}
      {open?.view === 'form' && (
        <HabitForm
          key="form"
          initial={open.habit}
          isNew={open.isNew}
          onClose={open.isNew ? close : () => setOpen({ view: 'detail', id: open.habit.id })}
          onSaved={open.isNew ? close : () => setOpen({ view: 'detail', id: open.habit.id })}
          onDeleted={close}
        />
      )}
      {open?.view === 'timer' && timer && timed && <TimerSheet key="timer" habit={timed} timer={timer} onClose={close} />}
    </div>
  );
}
