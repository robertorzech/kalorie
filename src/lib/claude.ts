import Anthropic from '@anthropic-ai/sdk';

export type ClaudeMealResult = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  items: { name: string; qty_g?: number }[];
  confidence: number;
  note?: string;
};

const SYSTEM_PROMPT = `Jesteś dietetykiem, który z opisu posiłku w języku polskim wyodrębnia dane odżywcze.

Zasady:
- Zwracaj WYŁĄCZNIE JSON, bez komentarzy, bez bloków kodu.
- Pola: kcal (liczba całkowita), protein_g, carbs_g, fat_g (liczby), items (lista {name, qty_g}), confidence (0..1), note (opcjonalny krótki opis założeń).
- Jeśli użytkownik nie podał gramatury, zakładaj typową porcję dla Polski i obniż confidence do 0.4-0.6, w note opisz założenie ("zakładam 1 sztuka ~150 g").
- Jeśli porcję podano precyzyjnie, confidence 0.85-0.95.
- Zaokrąglaj kcal do 5, makra do 1 g.
- Jeżeli opis nie jest posiłkiem (np. "test", "halo"), zwróć kcal=0 i confidence=0 z note="nie rozpoznano posiłku".`;

export async function analyzeMeal(
  transcript: string,
  apiKey: string,
  model: string,
): Promise<ClaudeMealResult> {
  if (!apiKey) throw new Error('Brak klucza API. Wpisz go w Ustawieniach.');
  if (!transcript.trim()) throw new Error('Pusty opis posiłku.');

  const client = new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  });

  const response = await client.messages.create({
    model,
    max_tokens: 600,
    system: SYSTEM_PROMPT,
    messages: [
      { role: 'user', content: `Opis posiłku: "${transcript}"\n\nZwróć JSON:` },
      { role: 'assistant', content: '{' },
    ],
  });

  const block = response.content[0];
  if (!block || block.type !== 'text') {
    throw new Error('Nieoczekiwana odpowiedź z Claude.');
  }
  const raw = '{' + block.text;
  const jsonStr = extractJSON(raw);
  let parsed: ClaudeMealResult;
  try {
    parsed = JSON.parse(jsonStr) as ClaudeMealResult;
  } catch (e) {
    throw new Error('Claude zwrócił niepoprawny JSON: ' + (e as Error).message);
  }
  return normalize(parsed);
}

function extractJSON(text: string): string {
  // Find first '{' and matching '}' so trailing text from the model doesn't break parsing.
  const start = text.indexOf('{');
  if (start < 0) throw new Error('Brak JSON w odpowiedzi.');
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error('Niedomknięty JSON w odpowiedzi.');
}

function normalize(r: Partial<ClaudeMealResult>): ClaudeMealResult {
  return {
    kcal: Math.max(0, Math.round(Number(r.kcal) || 0)),
    protein_g: Math.max(0, Math.round(Number(r.protein_g) || 0)),
    carbs_g: Math.max(0, Math.round(Number(r.carbs_g) || 0)),
    fat_g: Math.max(0, Math.round(Number(r.fat_g) || 0)),
    items: Array.isArray(r.items) ? r.items : [],
    confidence: Math.max(0, Math.min(1, Number(r.confidence) || 0)),
    note: r.note,
  };
}
