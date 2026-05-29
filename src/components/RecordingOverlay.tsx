import { useEffect, useRef, useState } from 'react';
import { SpeechSession, isSpeechSupported } from '../lib/speech';

type Props = {
  lang: string;
  onCancel: () => void;
  onDone: (transcript: string) => void;
};

export function RecordingOverlay({ lang, onCancel, onDone }: Props) {
  const [transcript, setTranscript] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<SpeechSession | null>(null);
  const finalRef = useRef<string>('');

  useEffect(() => {
    if (!isSpeechSupported()) {
      setError('Rozpoznawanie mowy nie jest obsługiwane w tej przeglądarce. Użyj Safari (iOS 14.5+) lub Chrome.');
      return;
    }
    try {
      const session = new SpeechSession(lang, {
        onInterim: (text) => setTranscript(text),
        onFinal: (text) => {
          finalRef.current = text;
        },
        onError: (msg) => setError(msg),
        onEnd: () => {
          // emit final once recognition has truly stopped
          const text = finalRef.current || transcript;
          if (text.trim()) onDone(text.trim());
          else onCancel();
        },
      });
      sessionRef.current = session;
      session.start();
    } catch (e) {
      setError((e as Error).message);
    }
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      clearInterval(timer);
      sessionRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div className="overlay">
      {error ? (
        <div className="overlay-error">
          <div className="overlay-error-title">Ups</div>
          <div className="overlay-error-body">{error}</div>
          <button className="btn-light" onClick={onCancel}>
            Zamknij
          </button>
        </div>
      ) : (
        <>
          <div className="pulse">🎤</div>
          <div className="rec-timer">
            {mm}:{ss}
          </div>
          <div className="rec-status">Słucham…</div>
          <div className="rec-transcript">
            {transcript || 'Powiedz co zjadłeś.'}
            <span className="cursor">▎</span>
          </div>
          <div className="rec-actions">
            <button className="btn-ghost" onClick={onCancel}>
              Anuluj
            </button>
            <button
              className="btn-light"
              onClick={() => {
                // ensure the final transcript captured so far is sent even if recognition is mid-interim
                if (transcript.trim() && !finalRef.current.trim()) {
                  finalRef.current = transcript.trim();
                }
                sessionRef.current?.stop();
              }}
            >
              ■ Koniec
            </button>
          </div>
        </>
      )}
    </div>
  );
}
