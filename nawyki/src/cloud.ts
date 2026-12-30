// Zapis w bazie artefaktu na claude.ai (wariant `build:artefakt`).
// Każdy nawyk to jeden dokument w prywatnej kolekcji osoby, która ma otwartą stronę.
import type { Habit } from './types';

type Doc = Record<string, unknown>;
type Snapshot = { docs: { id: string; data(): Doc | undefined }[]; empty: boolean; metadata: { fromCache: boolean } };
type DocRef = { set(d: Doc): Promise<void>; update(d: Doc): Promise<void>; delete(): Promise<void> };
type Collection = { doc(id: string): DocRef; onSnapshot(next: (s: Snapshot) => void, error: () => void): () => void };
type Hot = { ready?: (boot: (data: Doc) => void) => void; data?: Doc; snapshot(take: () => Doc): void };

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown>; hot?: Hot };
  }
}

export type Status = 'loading' | 'slow' | 'off' | 'ready';

type Handlers = {
  /** Dane w formacie kopii zapasowej (JSON), gotowe dla parseData. */
  onData: (json: string) => void;
  onStatus: (s: Status) => void;
  onWriteError: () => void;
};

let handlers: Handlers;
let latest: Snapshot | null = null;
let pending = 0;
let habits: Promise<Collection | null>;
const queues = new Map<string, Promise<void>>();

function apply() {
  if (!latest) return;
  const docs = latest.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Doc & { id: string })
    .filter((d) => typeof d.name === 'string')
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
  const log = Object.fromEntries(docs.map((d) => [d.id, Object.entries(d.log ?? {}).flatMap(([day, done]) => (done === true ? [day] : []))]));
  handlers.onData(JSON.stringify({ habits: docs, log }));
}

async function open(): Promise<Collection | null> {
  const [db, user] = (await Promise.all([window.claude?.use('db'), window.claude?.use('user')])) as [
    { collection(path: string): Collection } | null | undefined,
    { id(): Promise<string | null> } | null | undefined,
  ];
  const id = await user?.id();
  return db && id ? db.collection(`data/users/${id}`) : null;
}

export function connect(h: Handlers) {
  handlers = h;
  habits = open().catch(() => null);
  const slow = setTimeout(() => h.onStatus('slow'), 10_000);
  const off = () => {
    clearTimeout(slow);
    h.onStatus('off');
  };
  void habits.then((c) => {
    if (!c) return off();
    c.onSnapshot((snap) => {
      // Pusty wynik z pamięci podręcznej nie znaczy, że nawyków nie ma.
      if (snap.metadata.fromCache && snap.empty) return;
      clearTimeout(slow);
      latest = snap;
      if (!pending) apply();
      h.onStatus('ready');
    }, off);
  });
}

/** Zapisy jednego nawyku idą po kolei; do ich końca na ekranie zostaje stan lokalny. */
function write(id: string, run: (ref: DocRef) => Promise<void>) {
  pending++;
  const attempt = async () => {
    const c = await habits;
    if (!c) throw new Error('Brak bazy');
    const ref = c.doc(id);
    try {
      await run(ref);
    } catch (e) {
      if ((e as { code?: string }).code !== 'unavailable') throw e;
      await new Promise((r) => setTimeout(r, 500 + Math.random() * 1000));
      await run(ref);
    }
  };
  const done = (queues.get(id) ?? Promise.resolve()).then(attempt).then(
    () => settle(false),
    () => settle(true),
  );
  queues.set(id, done);
}

function settle(failed: boolean) {
  pending--;
  if (!pending) apply();
  if (failed) handlers.onWriteError();
}

// Dni to mapa data → prawda/fałsz, żeby odhaczenia z dwóch urządzeń się nie nadpisywały.
export const writeDone = (id: string, day: string, done: boolean) => write(id, (r) => r.update({ log: { [day]: done } }));
export const writeDelete = (id: string) => write(id, (r) => r.delete());
export function writeHabit({ id, ...fields }: Habit, isNew: boolean) {
  const order = Date.now();
  write(id, (r) => (isNew ? r.set({ ...fields, order, log: {} }) : r.update(fields)));
}
