import { useMemo, useRef, useState } from 'react';
import { MODELS, type SharedData } from '../types';
import { activeMembers } from '../lib/nutrition';
import { getState, makeSetupLink, newId, replaceAllData, saveSettings, stableStringify, syncNow, upsertMember, useStore } from '../lib/store';

/** Akceptuje też pełny link, np. https://github.com/login/repo(.git). */
function normalizeRepo(v: string): string {
  return v
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
    .split('/')
    .slice(0, 2)
    .join('/');
}

function missingSync(repo: string, token: string): string {
  const miss: string[] = [];
  if (!repo.includes('/')) miss.push('repozytorium w formacie login/nazwa (np. robertorzech/jadlospis-dane)');
  if (!token.trim()) miss.push('token GitHub');
  return 'Aby włączyć synchronizację, uzupełnij: ' + miss.join(' oraz ') + '.';
}

export function SettingsView() {
  const settings = useStore((s) => s.settings);
  const sync = useStore((s) => s.sync);
  const data = useStore((s) => s.data);
  const members = useMemo(() => activeMembers(data), [data]);
  const [shareKey, setShareKey] = useState(true);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const shareLink = async () => {
    const link = makeSetupLink(shareKey);
    try {
      if (navigator.share) await navigator.share({ title: 'Jadłospis — konfiguracja', url: link });
      else {
        await navigator.clipboard.writeText(link);
        setMsg('Skopiowano link do schowka.');
      }
    } catch {
      /* anulowano */
    }
  };

  const exportJSON = () => {
    const blob = new Blob([stableStringify(getState().data, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jadlospis-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJSON = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as SharedData;
      if (!d.recipes || !d.plan) throw new Error();
      replaceAllData(d);
      setMsg('Zaimportowano kopię.');
    } catch {
      setMsg('Niepoprawny plik kopii.');
    }
  };

  const syncLabel =
    sync.state === 'off'
      ? 'Wyłączona — dane tylko na tym telefonie'
      : sync.state === 'syncing'
        ? 'Synchronizuję…'
        : sync.state === 'error'
          ? `Błąd: ${sync.message}`
          : `OK${sync.lastSync ? ' · ' + new Date(sync.lastSync).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : ''}`;

  return (
    <div className="content">
      <div className="header-row">
        <div className="title-big">Ustawienia</div>
      </div>

      <div className="card">
        <div className="card-title">👨‍👩‍👦 Rodzina</div>
        <p className="hint">Porcja = ile porcji dorosłego zjada dana osoba. Igor (3 lata) to zwykle 0,4–0,5 porcji i ok. 1200–1400 kcal dziennie.</p>
        {members.map((m) => (
          <div key={m.id} className="member-row">
            <input className="input emoji-input" value={m.emoji} onChange={(e) => upsertMember({ ...m, emoji: e.target.value })} />
            <input className="input grow" value={m.name} onChange={(e) => upsertMember({ ...m, name: e.target.value })} />
            <label className="mini-field">
              porcja
              <input
                className="input"
                inputMode="decimal"
                defaultValue={m.portion}
                onBlur={(e) => upsertMember({ ...m, portion: Number(e.target.value.replace(',', '.')) || m.portion })}
              />
            </label>
            <label className="mini-field">
              kcal/dzień
              <input
                className="input"
                inputMode="numeric"
                defaultValue={m.kcalTarget}
                onBlur={(e) => upsertMember({ ...m, kcalTarget: Number(e.target.value) || m.kcalTarget })}
              />
            </label>
            {!['tata', 'mama', 'igor'].includes(m.id) && (
              <button className="link" onClick={() => upsertMember({ ...m, deleted: true })}>
                ✕
              </button>
            )}
          </div>
        ))}
        <button className="btn" onClick={() => upsertMember({ id: newId(), name: 'Gość', emoji: '🙂', portion: 1, kcalTarget: 2000, updatedAt: Date.now() })}>
          + Dodaj osobę
        </button>
      </div>

      <div className="card">
        <div className="card-title">🔄 Wspólny plan (Ty + żona)</div>
        <p className="hint">
          Dane trzymamy w pliku JSON w <b>prywatnym</b> repozytorium GitHub. Oba telefony czytają i zapisują ten sam plik, więc widzicie to samo. Instrukcja w README.
        </p>
        <label className="field-label">Repozytorium (właściciel/nazwa)</label>
        <input
          className="input"
          placeholder="np. login/jadlospis-dane"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={settings.ghRepo}
          onChange={(e) => saveSettings({ ghRepo: e.target.value.trim() })}
          onBlur={(e) => saveSettings({ ghRepo: normalizeRepo(e.target.value) })}
        />
        <label className="field-label">Token GitHub (fine-grained, Contents: read & write)</label>
        <input className="input" type="password" autoCapitalize="off" autoCorrect="off" placeholder="github_pat_…" value={settings.ghToken} onChange={(e) => saveSettings({ ghToken: e.target.value.trim() })} />
        <div className="row gap8">
          <label className="mini-field grow">
            Plik
            <input className="input" value={settings.ghPath} onChange={(e) => saveSettings({ ghPath: e.target.value.trim() || 'jadlospis.json' })} />
          </label>
          <label className="mini-field grow">
            Gałąź (puste = domyślna)
            <input className="input" value={settings.ghBranch} onChange={(e) => saveSettings({ ghBranch: e.target.value.trim() })} />
          </label>
        </div>
        <div className={`sync-status ${sync.state}`}>Status: {syncLabel}</div>
        <button className="btn" onClick={() => void syncNow()} disabled={sync.state === 'off'}>
          Synchronizuj teraz
        </button>
        {sync.state === 'off' && <div className="hint">{missingSync(settings.ghRepo, settings.ghToken)}</div>}

        <div className="field-label">Drugi telefon</div>
        <p className="hint">Wyślij żonie link — po otwarciu go na jej telefonie aplikacja skonfiguruje się sama. Link zawiera token, więc wysyłaj go tylko jej (np. w prywatnej wiadomości).</p>
        <label className="toggle">
          <input type="checkbox" checked={shareKey} onChange={(e) => setShareKey(e.target.checked)} />
          <span>Dołącz klucz API Claude</span>
        </label>
        <button className="btn primary" onClick={shareLink} disabled={sync.state === 'off'}>
          📲 Udostępnij link konfiguracyjny
        </button>
      </div>

      <div className="card">
        <div className="card-title">✨ Claude (asystent przepisów)</div>
        <label className="field-label">Klucz API</label>
        <input className="input" type="password" placeholder="sk-ant-…" value={settings.apiKey} onChange={(e) => saveSettings({ apiKey: e.target.value.trim() })} />
        <p className="hint">Klucz z console.anthropic.com. Zapisany tylko na tym telefonie.</p>
        <label className="field-label">Model</label>
        <select className="input" value={settings.model} onChange={(e) => saveSettings({ model: e.target.value })}>
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div className="card">
        <div className="card-title">💾 Kopia zapasowa</div>
        <div className="row gap8">
          <button className="btn grow" onClick={exportJSON}>
            Eksportuj JSON
          </button>
          <button className="btn grow" onClick={() => fileRef.current?.click()}>
            Importuj
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJSON(e.target.files[0])} />
      </div>
      {msg && <div className="note ok">{msg}</div>}
      <p className="hint center-text">Jadłospis · {Object.values(data.recipes).filter((r) => !r.deleted).length} przepisów</p>
    </div>
  );
}
