import { useState } from 'react';
import type { Recipe, Slot } from './types';
import { WeekView } from './components/WeekView';
import { AddMealSheet, EntrySheet, addToPlan } from './components/PlanSheets';
import { emptyRecipe, RecipeDetail, RecipeEditor, RecipesView } from './components/Recipes';
import { AssistantView, type Target } from './components/AssistantView';
import { SettingsView } from './components/SettingsView';
import { ShoppingView } from './components/ShoppingView';
import { useStore } from './lib/store';

type Tab = 'week' | 'recipes' | 'shopping' | 'ai' | 'settings';
type Editing = { recipe: Recipe; plan: { date: string; slot: Slot }[] };

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'week', icon: '📅', label: 'Tydzień' },
  { id: 'recipes', icon: '📖', label: 'Przepisy' },
  { id: 'shopping', icon: '🛒', label: 'Zakupy' },
  { id: 'ai', icon: '✨', label: 'Asystent' },
  { id: 'settings', icon: '⚙️', label: 'Ustawienia' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('week');
  const [adding, setAdding] = useState<Target | null>(null);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [aiTarget, setAiTarget] = useState<Target | null>(null);
  const toBuy = useStore((s) => Object.values(s.data.shopping ?? {}).filter((i) => !i.deleted && !i.checked).length);

  return (
    <div className="app">
      <div className="screen">
        {tab === 'week' && <WeekView onAdd={(date, slot) => setAdding({ date, slot })} onEntry={setEntryId} />}
        {tab === 'recipes' && <RecipesView onOpen={setRecipeId} onNew={() => setEditing({ recipe: emptyRecipe(), plan: [] })} />}
        {tab === 'ai' && (
          <AssistantView
            target={aiTarget}
            clearTarget={() => setAiTarget(null)}
            onDone={(id) => {
              setTab('week');
              setRecipeId(id);
            }}
            onEdit={(recipe, plan) => setEditing({ recipe, plan })}
            goSettings={() => setTab('settings')}
          />
        )}
        {tab === 'shopping' && <ShoppingView />}
        {tab === 'settings' && <SettingsView />}
      </div>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.id} className={`nav-item ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            <span className="nav-icon-wrap">
              <span className="nav-icon">{t.icon}</span>
              {t.id === 'shopping' && toBuy > 0 && <span className="nav-badge">{toBuy}</span>}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {adding && (
        <AddMealSheet
          date={adding.date}
          slot={adding.slot}
          onClose={() => setAdding(null)}
          onAskAI={(date, slot) => {
            setAdding(null);
            setAiTarget({ date, slot });
            setTab('ai');
          }}
          onNewRecipe={() => {
            setAdding(null);
            setEditing({ recipe: emptyRecipe(), plan: [adding] });
          }}
        />
      )}
      {entryId && (
        <EntrySheet
          id={entryId}
          onClose={() => setEntryId(null)}
          onOpenRecipe={(id) => {
            setEntryId(null);
            setRecipeId(id);
          }}
        />
      )}
      {recipeId && <RecipeDetail id={recipeId} onClose={() => setRecipeId(null)} onEdit={(r) => setEditing({ recipe: r, plan: [] })} />}
      {editing && (
        <RecipeEditor
          initial={editing.recipe}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            for (const p of editing.plan) addToPlan(p.date, p.slot, { recipeId: id });
            setEditing(null);
            setRecipeId(id);
          }}
        />
      )}
    </div>
  );
}
