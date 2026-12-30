import { useMemo, useRef, useState } from 'react';
import type { ShoppingItem } from '../types';
import { addShopping, deleteShopping, upsertShopping, useStore } from '../lib/store';
import { SyncDot } from './ui';

const QTY = /^(.*\S)\s+((?:\d+(?:[.,]\d+)?|½|¼)\s*(?:szt\.?|sztuki|g|dag|kg|ml|l|op\.?|opak\.?|opakowania|paczk[ai]|puszk[ai]|słoik[ai]?|pęczek|pęczki)?|x\s*\d+)$/i;

/** "mleko 2 l" → { name: "mleko", qty: "2 l" } */
export function parseItem(line: string): { name: string; qty?: string } {
  const t = line.trim().replace(/^[-•*]\s*/, '');
  const m = t.match(QTY);
  return m ? { name: m[1], qty: m[2] } : { name: t };
}

export function ShoppingView() {
  const shopping = useStore((s) => s.data.shopping);
  const recipes = useStore((s) => s.data.recipes);
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(true);
  const input = useRef<HTMLInputElement>(null);

  const { todo, done } = useMemo(() => {
    const all = Object.values(shopping ?? {}).filter((i) => !i.deleted);
    return {
      todo: all.filter((i) => !i.checked).sort((a, b) => a.createdAt - b.createdAt),
      done: all.filter((i) => i.checked).sort((a, b) => b.updatedAt - a.updatedAt),
    };
  }, [shopping]);

  const add = () => {
    const lines = text.split(/\n/).map(parseItem).filter((l) => l.name);
    if (!lines.length) return;
    addShopping(lines);
    setText('');
    input.current?.focus();
  };

  const toggle = (it: ShoppingItem) => upsertShopping([{ ...it, checked: !it.checked }]);

  const row = (it: ShoppingItem) => {
    const r = it.recipeId ? recipes[it.recipeId] : undefined;
    return (
      <div key={it.id} className={`shop-row ${it.checked ? 'done' : ''}`}>
        <button className="shop-main" onClick={() => toggle(it)}>
          <span className={`shop-check ${it.checked ? 'on' : ''}`}>{it.checked ? '✓' : ''}</span>
          <span className="grow">
            <span className="shop-name">{it.name}</span>
            {r && !r.deleted && <span className="dim small shop-from">{r.emoji} {r.name}</span>}
          </span>
          {it.qty && <span className="shop-qty">{it.qty}</span>}
        </button>
        <button className="shop-del" onClick={() => deleteShopping([it.id])} aria-label={`Usuń ${it.name}`}>
          ✕
        </button>
      </div>
    );
  };

  return (
    <div className="content">
      <div className="header-row">
        <div>
          <div className="title-big">
            Zakupy <SyncDot />
          </div>
          <div className="date">{todo.length ? `${todo.length} do kupienia` : 'Wszystko kupione'}</div>
        </div>
      </div>

      <form
        className="shop-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          ref={input}
          className="input grow"
          placeholder="np. mleko 2 l"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // Wklejona lista (np. z notatek) — każda linia to osobna pozycja.
            const pasted = e.clipboardData.getData('text');
            if (pasted.includes('\n')) {
              e.preventDefault();
              addShopping(pasted.split('\n').map(parseItem).filter((l) => l.name));
            }
          }}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button className="pill accent" type="submit" disabled={!text.trim()}>
          Dodaj
        </button>
      </form>

      {todo.length === 0 && done.length === 0 && (
        <div className="empty">
          Lista jest pusta. Wpisz produkt i naciśnij „Dodaj”. Możesz też dodać składniki z przepisu przyciskiem 🛒 na jego stronie.
        </div>
      )}

      <div className="shop-list">{todo.map(row)}</div>

      {done.length > 0 && (
        <>
          <div className="row gap8">
            <button className="field-label grow left" onClick={() => setShowDone(!showDone)}>
              {showDone ? '▾' : '▸'} Kupione ({done.length})
            </button>
            <button
              className="link small"
              onClick={() => {
                if (confirm(`Usunąć ${done.length} kupionych pozycji z listy?`)) deleteShopping(done.map((i) => i.id));
              }}
            >
              Wyczyść kupione
            </button>
          </div>
          {showDone && <div className="shop-list">{done.map(row)}</div>}
        </>
      )}
      <p className="hint">Lista jest wspólna — zmiany widać na obu telefonach po synchronizacji.</p>
    </div>
  );
}
