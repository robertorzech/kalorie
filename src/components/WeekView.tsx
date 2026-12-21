import { useEffect, useMemo, useRef, useState } from 'react';
import { SLOTS, type Slot } from '../types';
import { addDays, dayName, dayShort, shortDate, today, weekDays, weekLabel, weekStart } from '../lib/dates';
import { activeMembers, dayTotals, eatsIt, entriesFor, entryNutrition, entryTitle, r5 } from '../lib/nutrition';
import { syncNow, useStore } from '../lib/store';
import { SyncDot } from './ui';

type Props = {
  onAdd: (date: string, slot: Slot) => void;
  onEntry: (id: string) => void;
};

export function WeekView({ onAdd, onEntry }: Props) {
  const data = useStore((s) => s.data);
  const [start, setStart] = useState(() => weekStart(today()));
  const days = weekDays(start);
  const t = today();
  const members = useMemo(() => activeMembers(data), [data]);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Po otwarciu przewiń do dzisiejszego dnia.
    if (start === weekStart(t)) {
      document.getElementById(`day-${t}`)?.scrollIntoView({ block: 'start' });
    } else {
      scroller.current?.scrollTo({ top: 0 });
    }
  }, [start, t]);

  return (
    <div className="content" ref={scroller}>
      <div className="week-head">
      <div className="header-row">
        <div>
          <div className="title-big">
            Jadłospis <SyncDot />
          </div>
          <div className="date">{weekLabel(start)}</div>
        </div>
        <div className="row gap8">
          <button className="icon-btn" onClick={() => setStart(addDays(start, -7))} aria-label="Poprzedni tydzień">
            ‹
          </button>
          <button className="pill" onClick={() => { setStart(weekStart(t)); void syncNow(); }}>
            Dziś
          </button>
          <button className="icon-btn" onClick={() => setStart(addDays(start, 7))} aria-label="Następny tydzień">
            ›
          </button>
        </div>
      </div>
      <div className="week-strip">
        {days.map((d) => {
          const dayEntries = entriesFor(data, d);
          return (
            <button
              key={d}
              className={`strip-day ${d === t ? 'today' : ''}`}
              onClick={() => document.getElementById(`day-${d}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              <span className="strip-dow">{dayShort(d)}</span>
              <span className="strip-num">{Number(d.slice(8))}</span>
              <span className="strip-dots">
                {SLOTS.map((s) => (
                  <i key={s.id} className={dayEntries.some((e) => e.slot === s.id) ? 'on' : ''} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      </div>

      {days.map((d) => {
        const entries = entriesFor(data, d);
        const totals = dayTotals(data, d);
        return (
          <section key={d} id={`day-${d}`} className={`day-card ${d === t ? 'today' : ''} ${d < t ? 'past' : ''}`}>
            <div className="day-head">
              <div>
                <div className="day-name">{d === t ? 'Dziś' : dayName(d)}</div>
                <div className="date">{d === t ? dayName(d) + ', ' : ''}{shortDate(d)}</div>
              </div>
              {entries.length > 0 && (
                <div className="day-kcal">
                  {totals.map(({ member, total, unknown }) => {
                    const pct = member.kcalTarget ? total.kcal / member.kcalTarget : 0;
                    const cls = pct > 1.1 ? 'over' : pct >= 0.8 ? 'ok' : 'low';
                    return (
                      <span key={member.id} className={`kcal-chip ${cls}`} title={`${member.name}: ${r5(total.kcal)} / ${member.kcalTarget} kcal`}>
                        {member.emoji} {r5(total.kcal)}
                        {unknown > 0 ? '+' : ''}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            {SLOTS.map((s) => {
              const list = entries.filter((e) => e.slot === s.id);
              return (
                <div key={s.id} className="slot-row">
                  <div className="slot-label">
                    <span className="slot-icon">{s.icon}</span>
                    {s.label}
                  </div>
                  <div className="slot-items">
                    {list.map((e) => {
                      const { emoji, name } = entryTitle(e, data.recipes);
                      const n = entryNutrition(e, data.recipes);
                      const who = members.filter((m) => eatsIt(e, m.id));
                      return (
                        <button key={e.id} className="meal-pill" onClick={() => onEntry(e.id)}>
                          <span className="meal-emoji">{emoji}</span>
                          <span className="meal-name">{name}</span>
                          {who.length !== members.length && <span className="meal-who">{who.map((m) => m.emoji).join('')}</span>}
                          {n && <span className="meal-kcal">{r5(n.kcal)}</span>}
                        </button>
                      );
                    })}
                    <button className="add-btn" onClick={() => onAdd(d, s.id)} aria-label={`Dodaj: ${s.label}`}>
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      <p className="hint">kcal przy posiłku = 1 porcja dorosłego. Suma dnia liczona dla każdej osoby wg jej porcji (Ustawienia).</p>
    </div>
  );
}
