import { useState } from 'react';
import type { Meal } from '../types';

type Props = {
  meal: Meal;
  onCancel: () => void;
  onSave: (factor: number) => void;
};

export function MealEditModal({ meal, onCancel, onSave }: Props) {
  const baseFactor = meal.portionFactor || 1;
  const [factor, setFactor] = useState(baseFactor);
  const ratio = factor / baseFactor;
  const previewKcal = Math.round(meal.kcal * ratio);
  const previewP = Math.round(meal.protein_g * ratio);
  const previewC = Math.round(meal.carbs_g * ratio);
  const previewF = Math.round(meal.fat_g * ratio);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">Edycja porcji</div>
        <div className="modal-sub">{meal.transcript}</div>

        <div className="portion-display">
          <span className="portion-pct">{Math.round(factor * 100)}%</span>
          <span className="portion-hint">oryginalnej porcji</span>
        </div>

        <input
          type="range"
          min={0.25}
          max={3}
          step={0.05}
          value={factor}
          onChange={(e) => setFactor(parseFloat(e.target.value))}
          className="portion-slider"
        />

        <div className="portion-presets">
          {[0.5, 0.75, 1, 1.5, 2].map((p) => (
            <button key={p} className={`preset ${factor === p ? 'active' : ''}`} onClick={() => setFactor(p)}>
              {Math.round(p * 100)}%
            </button>
          ))}
        </div>

        <div className="preview-card">
          <div className="preview-row">
            <span>Kalorie</span>
            <strong>{previewKcal} kcal</strong>
          </div>
          <div className="preview-row">
            <span>Białko</span>
            <strong>{previewP} g</strong>
          </div>
          <div className="preview-row">
            <span>Węgle</span>
            <strong>{previewC} g</strong>
          </div>
          <div className="preview-row">
            <span>Tłuszcz</span>
            <strong>{previewF} g</strong>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-ghost" onClick={onCancel}>
            Anuluj
          </button>
          <button className="btn-light" onClick={() => onSave(factor)}>
            Zapisz
          </button>
        </div>
      </div>
    </div>
  );
}
