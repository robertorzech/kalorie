import { useMemo, useRef, useState } from 'react';
import type { ShoppingItem } from '../types';
import { addShopping, deleteShopping, setShoppingCategory, upsertShopping, useStore } from '../lib/store';
import { CATEGORIES, CATEGORY, categoryOf, type CategoryId } from '../lib/categories';
import { Sheet, SyncDot } from './ui';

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
  const learned = useStore((s) => s.data.shoppingCats);
  const [text, setText] = useState('');
  const [picking, setPicking] = useState<ShoppingItem | null>(null);
  const [lastAdded, setLastAdded] = useState('');
  const [showDone, setShowDone] = useState(true);
  const input = useRef<HTMLInputElement>(null);

  const { todo, done, groups } = useMemo(() => {
    const all = Object.values(shopping ?? {}).filter((i) => !i.deleted);
    const todo = all.filter((i) => !i.checked).sort((a, b) => a.createdAt - b.createdAt);
    // Grupy w kolejności alejek sklepu; puste pomijamy.
    const byCat = new Map<CategoryId, ShoppingItem[]>();
    for (const it of todo) {
      const c = categoryOf(it, learned);
      if (!byCat.has(c)) byCat.set(c, []);
      byCat.get(c)!.push(it);
    }
    return {
      todo,
      done: all.filter((i) => i.checked).sort((a, b) => b.updatedAt - a.updatedAt),
      groups: CATEGORIES.filter((c) => byCat.has(c.id)).map((c) => ({ ...c, items: byCat.get(c.id)! })),
    };
  }, [shopping, learned]);

  const add = () => {
    const lines = text.split(/\n/).map(parseItem).filter((l) => l.name);
    if (!lines.length) return;
    addShopping(lines);
    const c = CATEGORY[categoryOf(lines[0], learned)];
    setLastAdded(lines.length === 1 ? `${lines[0].name} → ${c.emoji} ${c.label}` : `Dodano ${lines.length} poz.`);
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
        {!it.checked && (
          <button className="shop-cat" onClick={() => setPicking(it)} aria-label={`Zmień kategorię: ${it.name}`} title="Zmień kategorię">
            {CATEGORY[categoryOf(it, learned)].emoji}
          </button>
        )}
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

      {lastAdded && <div className="hint">✓ {lastAdded}{lastAdded.includes('→') ? ' · zła kategoria? Stuknij ikonę przy pozycji.' : ''}</div>}

      {groups.map((g) => (
        <section key={g.id} className="shop-group">
          <div className="shop-group-head">
            <span>{g.emoji}</span> {g.label} <span className="dim">· {g.items.length}</span>
          </div>
          <div className="shop-list">{g.items.map(row)}</div>
        </section>
      ))}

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
      <p className="hint">Lista jest wspólna — zmiany widać na obu telefonach po synchronizacji. Kategorię przypisuję automatycznie; jeśli się pomylę, stuknij ikonę przy pozycji — zapamiętam wybór na przyszłość.</p>

      {picking && (
        <Sheet title={`Kategoria: ${picking.name}`} onClose={() => setPicking(null)}>
          <div className="cat-grid">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={`cat-btn ${categoryOf(picking, learned) === c.id ? 'on' : ''}`}
                onClick={() => {
                  setShoppingCategory(picking, c.id);
                  setPicking(null);
                }}
              >
                <span className="cat-emoji">{c.emoji}</span>
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
