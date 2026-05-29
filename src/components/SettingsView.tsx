import { useEffect, useState } from 'react';
import type { Settings } from '../types';
import { saveSettings } from '../lib/storage';
import { addMeal, clearAll, getAllMeals } from '../lib/db';

type Props = {
  settings: Settings;
  onChange: (s: Settings) => void;
};

export function SettingsView({ settings, onChange }: Props) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [mealCount, setMealCount] = useState(0);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    getAllMeals().then((m) => setMealCount(m.length));
  }, []);

  function persist(next: Settings) {
    setDraft(next);
    saveSettings(next);
    onChange(next);
  }

  function maskKey(k: string): string {
    if (!k) return '— nie ustawiono —';
    if (k.length < 12) return '•'.repeat(k.length);
    return k.slice(0, 7) + '…' + k.slice(-4);
  }

  async function exportJSON() {
    const meals = await getAllMeals();
    const data = JSON.stringify({ version: 1, exportedAt: Date.now(), settings: { ...draft, apiKey: '' }, meals }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalorie-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON(file: File) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        if (!Array.isArray(parsed.meals)) throw new Error('Niepoprawny format pliku');
        for (const m of parsed.meals) await addMeal(m);
        const refreshed = await getAllMeals();
        setMealCount(refreshed.length);
        alert(`Zaimportowano ${parsed.meals.length} posiłków.`);
      } catch (e) {
        alert('Błąd importu: ' + (e as Error).message);
      }
    };
    reader.readAsText(file);
  }

  async function handleClearAll() {
    if (!confirm('Na pewno usunąć wszystkie posiłki? Tej operacji nie można cofnąć.')) return;
    if (!confirm('Naprawdę? Ostatnia szansa.')) return;
    await clearAll();
    setMealCount(0);
  }

  return (
    <div className="content">
      <div className="header-row">
        <div className="title-big">Ustawienia</div>
      </div>

      <div className="settings-section">
        <div className="settings-label">Cel dzienny</div>
        <div className="settings-card">
          <NumberRow label="Kalorie" unit="kcal" value={draft.kcalLimit} onChange={(v) => persist({ ...draft, kcalLimit: v })} />
          <NumberRow label="Białko" unit="g" value={draft.proteinTarget} onChange={(v) => persist({ ...draft, proteinTarget: v })} />
          <NumberRow label="Węgle" unit="g" value={draft.carbsTarget} onChange={(v) => persist({ ...draft, carbsTarget: v })} />
          <NumberRow label="Tłuszcz" unit="g" value={draft.fatTarget} onChange={(v) => persist({ ...draft, fatTarget: v })} />
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-label">Claude API</div>
        <div className="settings-card">
          <div className="settings-row col">
            <div className="settings-row-title">Klucz API</div>
            <input
              type={showKey ? 'text' : 'password'}
              value={draft.apiKey}
              placeholder="sk-ant-..."
              onChange={(e) => persist({ ...draft, apiKey: e.target.value })}
              className="text-input"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            <div className="settings-row-meta">
              <button className="link-btn" onClick={() => setShowKey((s) => !s)}>
                {showKey ? 'Ukryj' : 'Pokaż'}
              </button>
              <span className="muted">{maskKey(draft.apiKey)}</span>
            </div>
          </div>
          <div className="settings-row col">
            <div className="settings-row-title">Model</div>
            <select
              className="text-input"
              value={draft.model}
              onChange={(e) => persist({ ...draft, model: e.target.value })}
            >
              <option value="claude-haiku-4-5-20251001">Haiku 4.5 (szybki, tani)</option>
              <option value="claude-sonnet-4-6">Sonnet 4.6 (dokładniejszy)</option>
              <option value="claude-opus-4-7">Opus 4.7 (najlepszy)</option>
            </select>
          </div>
          <div className="settings-row col">
            <div className="settings-row-title">Język rozpoznawania mowy</div>
            <select
              className="text-input"
              value={draft.speechLang}
              onChange={(e) => persist({ ...draft, speechLang: e.target.value })}
            >
              <option value="pl-PL">Polski</option>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
            </select>
          </div>
        </div>
        <div className="hint">
          Klucz zostaje wyłącznie na tym urządzeniu (localStorage). Nie wysyłamy go nigdzie poza api.anthropic.com.
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-label">Dane</div>
        <div className="settings-card">
          <div className="settings-row">
            <span className="settings-row-title">Posiłków zapisanych</span>
            <span className="settings-row-value">{mealCount}</span>
          </div>
        </div>
        <button className="export-btn" onClick={exportJSON}>
          ⤓  Eksportuj JSON
        </button>
        <label className="export-btn ghost">
          ⤒  Importuj backup
          <input
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJSON(f);
              e.target.value = '';
            }}
          />
        </label>
        <div className="hint">iOS Safari potrafi wyczyścić IndexedDB po ~7 dniach nieaktywności PWA. Rób backup od czasu do czasu.</div>
      </div>

      <div className="settings-section">
        <div className="settings-label">Niebezpieczne</div>
        <div className="settings-card">
          <button className="danger-row" onClick={handleClearAll}>
            Wyczyść wszystkie dane
          </button>
        </div>
      </div>

      <div className="footer">Kalorie · PWA · {new Date().getFullYear()}</div>
    </div>
  );
}

function NumberRow({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="settings-row">
      <span className="settings-row-title">{label}</span>
      <div className="num-input">
        <input
          type="number"
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))}
        />
        <span className="num-unit">{unit}</span>
      </div>
    </div>
  );
}
