import { useEffect, useState } from 'react';
import type { DayTotals, Settings } from '../types';
import { getDayTotals } from '../lib/db';
import { todayLocal } from '../lib/storage';

type Props = { settings: Settings };
type Period = 7 | 30 | 9999;

const POLISH_WEEKDAYS = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const POLISH_MONTHS = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];

function formatDayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = todayLocal();
  if (date === today) return 'Dzisiaj';
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (date === yKey) return 'Wczoraj';
  return `${POLISH_WEEKDAYS[dt.getDay()]}, ${d} ${POLISH_MONTHS[m - 1]}`;
}

export function History({ settings }: Props) {
  const [period, setPeriod] = useState<Period>(30);
  const [days, setDays] = useState<DayTotals[]>([]);

  useEffect(() => {
    getDayTotals(period).then(setDays);
  }, [period]);

  const avg = days.length > 0 ? Math.round(days.reduce((s, d) => s + d.kcal, 0) / days.length) : 0;
  const diff = avg - settings.kcalLimit;

  return (
    <div className="content">
      <div className="header-row">
        <div className="title-big">Historia</div>
      </div>

      <div className="nav-tabs">
        <button className={`nav-tab ${period === 7 ? 'active' : ''}`} onClick={() => setPeriod(7)}>
          7 dni
        </button>
        <button className={`nav-tab ${period === 30 ? 'active' : ''}`} onClick={() => setPeriod(30)}>
          30 dni
        </button>
        <button className={`nav-tab ${period === 9999 ? 'active' : ''}`} onClick={() => setPeriod(9999)}>
          Wszystko
        </button>
      </div>

      {days.length === 0 ? (
        <div className="empty-state">Brak danych. Po zapisaniu pierwszego posiłku tu pojawi się historia.</div>
      ) : (
        <>
          <div className="avg-card">
            <div className="avg-label">Średnia z {days.length === 1 ? '1 dnia' : `${days.length} dni`}</div>
            <div className="avg-value">
              {avg} <span className="avg-unit">kcal/dzień</span>
            </div>
            <div className={`avg-diff ${diff <= 0 ? 'good' : 'bad'}`}>
              {diff <= 0 ? `${diff} vs limit · trzymasz cel` : `+${diff} vs limit · nad celem`}
            </div>
          </div>

          {days.map((d) => {
            const over = d.kcal > settings.kcalLimit;
            return (
              <div className="day-card" key={d.date}>
                <div className="day-info">
                  <div className="day-date">{formatDayLabel(d.date)}</div>
                  <div className="day-meta">
                    {d.meals} {d.meals === 1 ? 'posiłek' : d.meals < 5 ? 'posiłki' : 'posiłków'} · {d.protein_g} g
                    białka
                  </div>
                </div>
                <div className="day-kcal-wrap">
                  <div className={`day-kcal ${over ? 'over' : 'under'}`}>{d.kcal}</div>
                  <div className="day-kcal-label">/ {settings.kcalLimit}</div>
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
