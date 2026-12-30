import { useEffect } from 'react';
import { Pause, Play } from 'lucide-react';
import { cancelTimer, setDone, timerLeft, toggleTimer } from './store';
import type { Habit, Timer } from './types';
import { Ring, Sheet, tint } from './ui';

export function clock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function TimerSheet({ habit, timer, onClose }: { habit: Habit; timer: Timer; onClose: () => void }) {
  const left = timerLeft(timer);
  const running = timer.endsAt !== null;

  // Ekran nie gaśnie, dopóki minutnik jest otwarty i działa.
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let active = true;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => (active ? (lock = l) : void l.release()),
        () => {},
      );
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [running]);

  return (
    <Sheet title={habit.name} onClose={onClose}>
      <div className="timer" style={tint(habit.color)}>
        <Ring value={1 - left / timer.totalMs} size={260} stroke={16}>
          <span className="timer-left" role="timer">
            {clock(left)}
          </span>
        </Ring>
        <button className="btn primary" onClick={toggleTimer}>
          {running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />} {running ? 'Pauza' : 'Wznów'}
        </button>
        <button className="btn" onClick={() => setDone(habit.id, timer.date, true)}>
          Zakończ i odhacz
        </button>
        <button className="btn quiet" onClick={cancelTimer}>
          Anuluj minutnik
        </button>
        <p className="note">Gdy czas minie, nawyk odhaczy się sam, nawet jeśli zamkniesz to okno.</p>
      </div>
    </Sheet>
  );
}
