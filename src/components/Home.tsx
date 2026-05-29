import { useEffect, useState } from 'react';
import type { Meal, Settings } from '../types';
import { addMeal, deleteMeal, getMealsForDate, totalsForMeals, updateMeal } from '../lib/db';
import { todayLocal, dateFromTimestamp } from '../lib/storage';
import { analyzeMeal } from '../lib/claude';
import { RecordingOverlay } from './RecordingOverlay';
import { MealEditModal } from './MealEditModal';

type Props = {
  settings: Settings;
  onGoToSettings: () => void;
};

type Stage = 'idle' | 'recording' | 'analyzing' | 'error';

const POLISH_MONTHS = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];
const POLISH_WEEKDAYS = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

function formatHumanDate(): string {
  const d = new Date();
  return `${POLISH_WEEKDAYS[d.getDay()]}, ${d.getDate()} ${POLISH_MONTHS[d.getMonth()]}`;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function Home({ settings, onGoToSettings }: Props) {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [stage, setStage] = useState<Stage>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const today = todayLocal();

  async function refresh() {
    setMeals(await getMealsForDate(today));
  }

  useEffect(() => {
    refresh();
    // re-fetch when day rolls over while app is open
    const interval = setInterval(() => {
      if (todayLocal() !== today) refresh();
    }, 60000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = totalsForMeals(meals);
  const remaining = settings.kcalLimit - totals.kcal;
  const progressPct = Math.min(100, (totals.kcal / settings.kcalLimit) * 100);

  async function handleTranscript(transcript: string) {
    setStage('analyzing');
    setErrorMsg(null);
    try {
      const result = await analyzeMeal(transcript, settings.apiKey, settings.model);
      const ts = Date.now();
      const meal: Meal = {
        id: `${ts}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: ts,
        date: dateFromTimestamp(ts),
        transcript,
        kcal: result.kcal,
        protein_g: result.protein_g,
        carbs_g: result.carbs_g,
        fat_g: result.fat_g,
        items: result.items,
        confidence: result.confidence,
        note: result.note,
        portionFactor: 1,
      };
      await addMeal(meal);
      await refresh();
      setStage('idle');
      if (navigator.vibrate) navigator.vibrate(20);
    } catch (e) {
      setErrorMsg((e as Error).message);
      setStage('error');
    }
  }

  async function handleDelete(id: string) {
    await deleteMeal(id);
    await refresh();
  }

  async function handleSavePortion(id: string, factor: number) {
    const meal = meals.find((m) => m.id === id);
    if (!meal) return;
    const baseFactor = meal.portionFactor || 1;
    const ratio = factor / baseFactor;
    const updated: Meal = {
      ...meal,
      kcal: Math.round(meal.kcal * ratio),
      protein_g: Math.round(meal.protein_g * ratio),
      carbs_g: Math.round(meal.carbs_g * ratio),
      fat_g: Math.round(meal.fat_g * ratio),
      portionFactor: factor,
      confidence: Math.max(meal.confidence, 0.9),
    };
    await updateMeal(updated);
    setEditingMeal(null);
    await refresh();
  }

  const apiMissing = !settings.apiKey;

  return (
    <>
      <div className="content">
        <div className="header-row">
          <div className="date">{formatHumanDate()}</div>
          <button className="icon-btn" onClick={onGoToSettings} aria-label="Ustawienia">
            ⚙
          </button>
        </div>

        {apiMissing && (
          <div className="warning-card" onClick={onGoToSettings}>
            Brak klucza Claude API. Dotknij, aby ustawić.
          </div>
        )}

        <div className="counter-card">
          <div className="counter-label">Zostało na dziś</div>
          <div className="counter-big">
            <span className="kcal-used">{totals.kcal}</span>
            <span className="kcal-limit">/ {settings.kcalLimit} kcal</span>
          </div>
          <div className={`remaining ${remaining < 0 ? 'over' : ''}`}>
            {remaining >= 0 ? `+${remaining} kcal do limitu` : `${remaining} kcal nad limitem`}
          </div>
          <div className="progress">
            <div
              className="progress-fill"
              style={{
                width: `${progressPct}%`,
                background: remaining < 0 ? '#ef4444' : 'linear-gradient(90deg, #4ade80, #22d3ee)',
              }}
            />
          </div>
        </div>

        <div className="macros">
          <Macro label="Białko" value={totals.protein_g} target={settings.proteinTarget} color="#ef4444" />
          <Macro label="Węgle" value={totals.carbs_g} target={settings.carbsTarget} color="#fbbf24" />
          <Macro label="Tłuszcz" value={totals.fat_g} target={settings.fatTarget} color="#22d3ee" />
        </div>

        <div className="meals-label">Dzisiejsze posiłki · {meals.length}</div>

        {meals.length === 0 && (
          <div className="empty-state">Brak posiłków. Dotknij mikrofonu i powiedz co zjadłeś.</div>
        )}

        {meals.map((m) => (
          <MealRow key={m.id} meal={m} onEdit={() => setEditingMeal(m)} onDelete={() => handleDelete(m.id)} />
        ))}

        <div className="mic-area">
          {stage === 'analyzing' ? (
            <>
              <div className="mic-btn analyzing">⋯</div>
              <div className="mic-hint">Claude liczy kalorie…</div>
            </>
          ) : (
            <>
              <button
                className="mic-btn"
                onClick={() => {
                  if (apiMissing) {
                    onGoToSettings();
                    return;
                  }
                  setErrorMsg(null);
                  setStage('recording');
                }}
                aria-label="Nagraj posiłek"
              >
                🎤
              </button>
              <div className="mic-hint">Dotknij, aby dodać posiłek</div>
            </>
          )}
        </div>

        {errorMsg && stage === 'error' && (
          <div className="error-toast" onClick={() => setStage('idle')}>
            {errorMsg}
            <div className="error-toast-hint">dotknij aby zamknąć</div>
          </div>
        )}
      </div>

      {stage === 'recording' && (
        <RecordingOverlay
          lang={settings.speechLang}
          onCancel={() => setStage('idle')}
          onDone={handleTranscript}
        />
      )}

      {editingMeal && (
        <MealEditModal
          meal={editingMeal}
          onCancel={() => setEditingMeal(null)}
          onSave={(factor) => handleSavePortion(editingMeal.id, factor)}
        />
      )}
    </>
  );
}

function Macro({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div className="macro">
      <div className="macro-label">{label}</div>
      <div className="macro-value">
        {value}
        <span className="macro-unit"> g</span>
      </div>
      <div className="macro-target">/ {target} g</div>
      <div className="macro-bar">
        <div className="macro-bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function MealRow({ meal, onEdit, onDelete }: { meal: Meal; onEdit: () => void; onDelete: () => void }) {
  const lowConf = meal.confidence < 0.6;
  const summary = meal.items.length > 0
    ? meal.items.map((i) => i.name).join(', ')
    : meal.transcript;
  return (
    <div className={`meal ${lowConf ? 'low-conf' : ''}`}>
      <div className="meal-info" onClick={onEdit}>
        <div className="meal-name">
          {summary}
          {lowConf && <span className="warn-icon"> ⚠</span>}
        </div>
        <div className={`meal-meta ${lowConf ? 'warn' : ''}`}>
          {formatTime(meal.timestamp)}
          {meal.note ? ` · ${meal.note}` : ''}
        </div>
      </div>
      <div className={`meal-kcal ${lowConf ? 'warn' : ''}`}>{lowConf ? '~' : ''}{meal.kcal}</div>
      <button
        className="meal-delete"
        onClick={(e) => {
          e.stopPropagation();
          if (confirm('Usunąć ten posiłek?')) onDelete();
        }}
        aria-label="Usuń"
      >
        ×
      </button>
    </div>
  );
}
