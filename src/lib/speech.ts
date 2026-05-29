// Thin wrapper around the Web Speech API (webkitSpeechRecognition on iOS Safari).
// We keep interim results for the live transcript UI; final transcript is what we send to Claude.

type SpeechCallbacks = {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySpeechRecognition = any;

function getRecognitionClass(): AnySpeechRecognition | null {
  const w = window as unknown as {
    SpeechRecognition?: AnySpeechRecognition;
    webkitSpeechRecognition?: AnySpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechSupported(): boolean {
  return getRecognitionClass() !== null;
}

export class SpeechSession {
  private recognition: AnySpeechRecognition;
  private finalChunks: string[] = [];
  private stopped = false;

  constructor(lang: string, cb: SpeechCallbacks) {
    const Cls = getRecognitionClass();
    if (!Cls) throw new Error('Speech recognition not supported in this browser.');
    this.recognition = new Cls();
    this.recognition.lang = lang;
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;

    this.recognition.onresult = (event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0].transcript;
        if (res.isFinal) {
          this.finalChunks.push(text);
        } else {
          interim += text;
        }
      }
      const combined = (this.finalChunks.join(' ') + ' ' + interim).trim();
      cb.onInterim(combined);
    };

    this.recognition.onerror = (e: { error?: string; message?: string }) => {
      // "no-speech" and "aborted" fire normally on stop, don't treat as user errors
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      cb.onError(e.message || e.error || 'Błąd rozpoznawania mowy');
    };

    this.recognition.onend = () => {
      if (!this.stopped) {
        // Sometimes recognition ends on its own mid-recording; restart to keep going
        try {
          this.recognition.start();
          return;
        } catch {
          // fall through to final emit
        }
      }
      const finalText = this.finalChunks.join(' ').trim();
      cb.onFinal(finalText);
      cb.onEnd();
    };
  }

  start() {
    try {
      this.recognition.start();
    } catch (e) {
      throw new Error('Nie udało się uruchomić mikrofonu: ' + (e as Error).message);
    }
  }

  stop() {
    this.stopped = true;
    try {
      this.recognition.stop();
    } catch {
      // ignore
    }
  }
}
