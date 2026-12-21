import { useEffect, type ReactNode } from 'react';
import type { Member, Nutrition, Slot } from '../types';
import { SLOTS } from '../types';
import { r0, r5, scale } from '../lib/nutrition';
import { useStore } from '../lib/store';

export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Zamknij">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function FullScreen({ title, onClose, actions, children }: { title: ReactNode; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="fullscreen">
      <div className="fs-head">
        <button className="icon-btn" onClick={onClose} aria-label="Wstecz">
          ‹
        </button>
        <div className="fs-title">{title}</div>
        <div className="fs-actions">{actions}</div>
      </div>
      <div className="fs-body">{children}</div>
    </div>
  );
}

export function SlotPicker({ value, onChange, multi }: { value: Slot[]; onChange: (v: Slot[]) => void; multi?: boolean }) {
  return (
    <div className="chips">
      {SLOTS.map((s) => {
        const on = value.includes(s.id);
        return (
          <button
            key={s.id}
            className={`chip ${on ? 'on' : ''}`}
            onClick={() => onChange(multi ? (on ? value.filter((x) => x !== s.id) : [...value, s.id]) : [s.id])}
          >
            {s.icon} {s.label}
          </button>
        );
      })}
    </div>
  );
}

export function MemberPicker({ members, value, onChange }: { members: Member[]; value: string[] | undefined; onChange: (v: string[] | undefined) => void }) {
  const all = !value || value.length === 0;
  return (
    <div className="chips">
      <button className={`chip ${all ? 'on' : ''}`} onClick={() => onChange(undefined)}>
        👨‍👩‍👦 Wszyscy
      </button>
      {members.map((m) => {
        const on = !all && value!.includes(m.id);
        return (
          <button
            key={m.id}
            className={`chip ${on ? 'on' : ''}`}
            onClick={() => {
              const cur = all ? [] : value!;
              const next = on ? cur.filter((x) => x !== m.id) : [...cur, m.id];
              onChange(next.length === 0 || next.length === members.length ? undefined : next);
            }}
          >
            {m.emoji} {m.name}
          </button>
        );
      })}
    </div>
  );
}

export function NutritionTable({ n, members }: { n: Nutrition; members: Member[] }) {
  const rows = [{ label: '1 porcja dorosłego', emoji: '🍽️', f: 1 }, ...members.map((m) => ({ label: m.name, emoji: m.emoji, f: m.portion }))];
  return (
    <table className="ntable">
      <thead>
        <tr>
          <th />
          <th>kcal</th>
          <th>B</th>
          <th>W</th>
          <th>T</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const x = scale(n, r.f);
          return (
            <tr key={r.label}>
              <td>
                {r.emoji} {r.label}
                {r.f !== 1 && <span className="dim"> ×{r.f}</span>}
              </td>
              <td className="strong">{r5(x.kcal)}</td>
              <td>{r0(x.protein_g)}</td>
              <td>{r0(x.carbs_g)}</td>
              <td>{r0(x.fat_g)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function SyncDot() {
  const sync = useStore((s) => s.sync);
  const label =
    sync.state === 'off'
      ? 'Tylko na tym telefonie'
      : sync.state === 'syncing'
        ? 'Synchronizuję…'
        : sync.state === 'error'
          ? 'Błąd synchronizacji'
          : 'Zsynchronizowano';
  return (
    <span className={`sync-dot ${sync.state}`} title={sync.message ?? label}>
      ●
    </span>
  );
}

export function useMembers() {
  return useStore((s) => s.data.members);
}
