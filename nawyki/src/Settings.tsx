import { useRef, useState } from 'react';
import { today } from '../../src/lib/dates';
import { plural } from './habits';
import { exportData, parseData, replaceData } from './store';
import type { Data } from './types';

export function Settings() {
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Data | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `nawyki-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage('Kopia zapisana w pobranych plikach.');
  };

  const choose = async (f: File) => {
    setMessage('');
    setPending(null);
    try {
      setPending(parseData(await f.text()));
    } catch (e) {
      setMessage(e instanceof SyntaxError ? 'To nie jest plik kopii (JSON).' : (e as Error).message);
    }
  };

  return (
    <div className="settings">
      <section>
        <h2>Kopia zapasowa</h2>
        <p>Nawyki są zapisane tylko na tym urządzeniu. Kopia pozwala przenieść je na inny telefon.</p>
        <button className="btn" onClick={download}>
          Zapisz kopię
        </button>
        <button className="btn" onClick={() => file.current?.click()}>
          Wczytaj kopię
        </button>
        <input
          ref={file}
          id="backup-file"
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void choose(f);
          }}
        />
        {pending && (
          <div className="confirm">
            <p>
              Kopia ma {pending.habits.length} {plural(pending.habits.length, 'nawyk', 'nawyki', 'nawyków')}. Zastąpi wszystko, co jest teraz w aplikacji.
            </p>
            <button className="btn" onClick={() => setPending(null)}>
              Anuluj
            </button>
            <button
              className="btn danger"
              onClick={() => {
                replaceData(pending);
                setPending(null);
                setMessage('Kopia wczytana.');
              }}
            >
              Zastąp dane
            </button>
          </div>
        )}
        <p role="status">{message}</p>
      </section>
      <section>
        <h2>Ikona na telefonie</h2>
        <p>iPhone: w Safari wybierz Udostępnij, potem „Do ekranu początkowego”.</p>
        <p>Android: w Chrome otwórz menu i wybierz „Zainstaluj aplikację”.</p>
      </section>
    </div>
  );
}
