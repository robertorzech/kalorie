export type Schedule =
  /** Dzienny: co `every` dni (1 = codziennie, 2 = co drugi dzień). */
  | { type: 'daily'; every: number }
  /** Tygodniowy: `times` razy w tygodniu, w dowolne dni. */
  | { type: 'weekly'; times: number };

export type Habit = {
  id: string;
  name: string;
  icon: string;
  color: string;
  schedule: Schedule;
  /** Czas jednego podejścia w minutach; 0 = bez czasu. */
  minutes: number;
  /** Data dodania (RRRR-MM-DD). */
  createdAt: string;
};

export type Timer = {
  habitId: string;
  /** Dzień, w którym nawyk zostanie odhaczony. */
  date: string;
  totalMs: number;
  /** Ustawione, gdy minutnik działa. */
  endsAt: number | null;
  /** Ile zostało, gdy minutnik stoi. */
  leftMs: number;
};

export type Data = {
  version: 1;
  habits: Habit[];
  /** habitId → posortowane daty wykonania. */
  log: Record<string, string[]>;
};
