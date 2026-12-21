// Asystent: Claude szuka przepisu w internecie (np. Cookidoo), czyta go, liczy kalorie
// i zwraca gotowy przepis przez narzędzie `zapisz_przepis` (+ opcjonalnie gdzie dodać do planu).

import Anthropic from '@anthropic-ai/sdk';
import type { Ingredient, Nutrition, Slot } from '../types';
import { addDays, dayName, today, weekStart } from './dates';

export type RecipeDraft = {
  name: string;
  emoji: string;
  description: string;
  source: string;
  servings: number;
  prepMinutes: number;
  ingredients: Ingredient[];
  steps: string[];
  nutrition: Nutrition;
  kidNote: string;
  slots: Slot[];
  aiNote: string;
  plan: { date: string; slot: Slot }[];
};

const SLOT_ENUM: Slot[] = ['sniadanie', 'obiad', 'kolacja', 'przekaska'];

const SYSTEM = `Jesteś asystentem rodzinnego planera posiłków (aplikacja po polsku). Rodzina: dwoje dorosłych i Igor (3 lata).

Twoje zadanie: na podstawie prośby użytkownika przygotować JEDEN przepis i zapisać go narzędziem "zapisz_przepis" (wywołaj je dokładnie raz, na końcu).

Skąd brać przepis:
- Jeśli użytkownik wskazuje źródło (np. Cookidoo, Kwestia Smaku, Aniagotuje, link), znajdź przepis narzędziem web_search, a potem przeczytaj stronę narzędziem web_fetch.
- Cookidoo (cookidoo.pl) często pokazuje tylko część przepisu bez logowania. Weź wszystko, co jest dostępne (tytuł, składniki, czas, porcje). Brakujące kroki uzupełnij rozsądnie na Thermomix lub tradycyjnie i NAPISZ to w polu ai_note.
- Jeśli użytkownik podaje własny opis lub składniki, nie szukaj w internecie — po prostu opracuj przepis.
- W polu source wpisz adres URL strony, z której faktycznie korzystałeś, albo nazwę źródła; puste, jeśli to przepis własny.

Wartości odżywcze:
- Oszacuj na 1 porcję dorosłego (nutrition), licząc ze składników i liczby porcji. Jeśli strona podaje wartości, użyj ich.
- Zaokrąglaj kcal do 5, makroskładniki do 1 g.

Dziecko (3 lata):
- W kid_note napisz krótko, czy danie jest OK dla 3-latka i co ewentualnie zmienić (mniej soli/cukru, ostre przyprawy, cała orzechy/winogrona — ryzyko zadławienia, miód OK powyżej 1 roku itp.). Puste, jeśli nie ma uwag.

Plan:
- Jeśli użytkownik prosi o dodanie do planu ("na sobotę na śniadanie", "na jutro obiad"), wypełnij plan[] datami YYYY-MM-DD wg podanego kontekstu dat. Tydzień zaczyna się w poniedziałek. Bez takiej prośby zostaw plan pusty.
- slots: do jakich posiłków danie pasuje (sniadanie, obiad, kolacja, przekaska).

Wszystkie teksty po polsku. Składniki z ilościami w gramach/sztukach/łyżkach, kroki krótkie i konkretne.
Jeśli prośba w ogóle nie dotyczy jedzenia, i tak wywołaj narzędzie z name="" i wyjaśnieniem w ai_note.`;

const TOOL: Anthropic.Beta.BetaTool = {
  name: 'zapisz_przepis',
  description: 'Zapisuje gotowy przepis w aplikacji i opcjonalnie dodaje go do planu posiłków.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: [
      'name', 'emoji', 'description', 'source', 'servings', 'prep_minutes', 'ingredients',
      'steps', 'nutrition', 'kid_note', 'slots', 'ai_note', 'plan',
    ],
    properties: {
      name: { type: 'string', description: 'Nazwa dania' },
      emoji: { type: 'string', description: 'Jedno emoji pasujące do dania' },
      description: { type: 'string', description: 'Jedno zdanie opisu' },
      source: { type: 'string', description: 'URL lub nazwa źródła; pusty dla własnego' },
      servings: { type: 'number', description: 'Liczba porcji dorosłych z przepisu' },
      prep_minutes: { type: 'number', description: 'Łączny czas przygotowania w minutach' },
      ingredients: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'amount'],
          properties: { name: { type: 'string' }, amount: { type: 'string' } },
        },
      },
      steps: { type: 'array', items: { type: 'string' } },
      nutrition: {
        type: 'object',
        additionalProperties: false,
        required: ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'],
        properties: {
          kcal: { type: 'number' },
          protein_g: { type: 'number' },
          carbs_g: { type: 'number' },
          fat_g: { type: 'number' },
          fiber_g: { type: 'number' },
        },
      },
      kid_note: { type: 'string' },
      slots: { type: 'array', items: { type: 'string', enum: SLOT_ENUM } },
      ai_note: { type: 'string', description: 'Założenia, braki w źródle, uwagi' },
      plan: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['date', 'slot'],
          properties: {
            date: { type: 'string', description: 'YYYY-MM-DD' },
            slot: { type: 'string', enum: SLOT_ENUM },
          },
        },
      },
    },
  },
};

function dateContext(): string {
  const t = today();
  const ws = weekStart(t);
  const days = (start: string) =>
    Array.from({ length: 7 }, (_, i) => addDays(start, i))
      .map((d) => `${dayName(d)} ${d}`)
      .join(', ');
  return `Dziś jest ${dayName(t)} ${t}.\nTen tydzień: ${days(ws)}.\nNastępny tydzień: ${days(addDays(ws, 7))}.`;
}

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function normalize(raw: Record<string, unknown>): RecipeDraft {
  const n = (raw.nutrition ?? {}) as Record<string, unknown>;
  const ingredients = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const plan = Array.isArray(raw.plan) ? raw.plan : [];
  return {
    name: str(raw.name).trim(),
    emoji: str(raw.emoji) || '🍽️',
    description: str(raw.description),
    source: str(raw.source),
    servings: Math.max(1, num(raw.servings, 4)),
    prepMinutes: Math.max(0, Math.round(num(raw.prep_minutes))),
    ingredients: ingredients.map((i: Record<string, unknown>) => ({ name: str(i?.name), amount: str(i?.amount) })),
    steps: (Array.isArray(raw.steps) ? raw.steps : []).map(str).filter(Boolean),
    nutrition: {
      kcal: Math.round(num(n.kcal)),
      protein_g: Math.round(num(n.protein_g)),
      carbs_g: Math.round(num(n.carbs_g)),
      fat_g: Math.round(num(n.fat_g)),
      fiber_g: Math.round(num(n.fiber_g)),
    },
    kidNote: str(raw.kid_note),
    slots: (Array.isArray(raw.slots) ? raw.slots : []).filter((s): s is Slot => SLOT_ENUM.includes(s as Slot)),
    aiNote: str(raw.ai_note),
    plan: plan
      .map((p: Record<string, unknown>) => ({ date: str(p?.date), slot: str(p?.slot) as Slot }))
      .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && SLOT_ENUM.includes(p.slot)),
  };
}

export type Progress = (msg: string) => void;

export type ImageInput = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string };

/** Zmniejsza zdjęcie/zrzut do max 1568 px i koduje jako JPEG (mniej danych, ten sam odczyt). */
export async function fileToImage(file: File): Promise<ImageInput & { preview: string }> {
  const bitmap = await createImageBitmap(file);
  const MAX = 1568;
  const k = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { mediaType: 'image/jpeg', data: url.split(',')[1], preview: url };
}

export async function askAssistant(
  request: string,
  opts: { apiKey: string; model: string; web: boolean; images?: ImageInput[]; onProgress?: Progress },
): Promise<RecipeDraft> {
  const images = opts.images ?? [];
  if (!opts.apiKey) throw new Error('Brak klucza API Claude. Wpisz go w Ustawieniach.');
  if (!request.trim() && images.length === 0) throw new Error('Napisz, jaki przepis przygotować, albo dodaj zrzuty ekranu.');

  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const tools: Anthropic.Beta.BetaToolUnion[] = [TOOL];
  if (opts.web) {
    tools.unshift(
      { type: 'web_search_20260318', name: 'web_search', max_uses: 5 },
      { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 6, max_content_tokens: 40000 },
    );
  }

  const text = images.length
    ? `${dateContext()}\n\nZałączone zrzuty ekranu (${images.length}) pokazują przepis, np. z aplikacji Cookidoo. ` +
      `Odczytaj z nich nazwę, porcje, czas, składniki z ilościami i kroki — dokładnie tak, jak są na obrazkach (pomiń elementy interfejsu). ` +
      `Jeśli czegoś nie widać, uzupełnij rozsądnie i napisz to w ai_note. Nie szukaj w internecie, chyba że prośba tego wymaga.\n\n` +
      `Prośba: ${request.trim() || 'Zapisz ten przepis.'}`
    : `${dateContext()}\n\nProśba: ${request.trim()}`;
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map(
      (img): Anthropic.Beta.BetaImageBlockParam => ({
        type: 'image',
        source: { type: 'base64', media_type: img.mediaType, data: img.data },
      }),
    ),
    { type: 'text', text },
  ];
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content }];

  const progress = opts.onProgress ?? (() => {});
  progress('Claude myśli…');

  for (let turn = 0; turn < 6; turn++) {
    const stream = client.beta.messages.stream({
      model: opts.model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      cache_control: { type: 'ephemeral' },
      system: SYSTEM,
      tools,
      messages,
    });
    stream.on('streamEvent', (ev) => {
      if (ev.type !== 'content_block_start') return;
      const b = ev.content_block;
      if (b.type === 'server_tool_use') {
        progress(b.name === 'web_search' ? '🔎 Szukam przepisu w internecie…' : '📄 Czytam stronę z przepisem…');
      } else if (b.type === 'tool_use') {
        progress('✍️ Spisuję przepis i liczę kalorie…');
      }
    });
    const msg = await stream.finalMessage();

    const call = msg.content.find((b) => b.type === 'tool_use' && b.name === TOOL.name);
    if (call && call.type === 'tool_use') {
      const draft = normalize(call.input as Record<string, unknown>);
      if (!draft.name) throw new Error(draft.aiNote || 'Claude nie rozpoznał przepisu.');
      return draft;
    }

    if (msg.stop_reason === 'pause_turn') {
      // Długie wyszukiwanie — kontynuujemy tę samą turę.
      messages.push({ role: 'assistant', content: msg.content });
      continue;
    }
    if (msg.stop_reason === 'refusal') {
      throw new Error('Claude odmówił wykonania tej prośby.' + (msg.stop_details?.explanation ? ' ' + msg.stop_details.explanation : ''));
    }
    if (msg.stop_reason === 'max_tokens') throw new Error('Odpowiedź była zbyt długa. Spróbuj doprecyzować prośbę.');

    // Claude odpowiedział tekstem zamiast narzędziem — poproś o zapis.
    const text = msg.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { text: string }).text)
      .join('\n')
      .trim();
    messages.push({ role: 'assistant', content: msg.content });
    messages.push({ role: 'user', content: 'Zapisz teraz przepis narzędziem zapisz_przepis.' });
    if (turn >= 2) throw new Error(text || 'Nie udało się przygotować przepisu.');
  }
  throw new Error('Nie udało się przygotować przepisu (zbyt wiele kroków).');
}

export function describeApiError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'Nieprawidłowy klucz API Claude.';
  if (e instanceof Anthropic.RateLimitError) return 'Za dużo zapytań — spróbuj za chwilę.';
  if (e instanceof Anthropic.APIConnectionError) return 'Brak połączenia z Claude. Sprawdź internet.';
  if (e instanceof Anthropic.APIError) return `Błąd Claude (${e.status ?? '?'}): ${e.message}`;
  return (e as Error)?.message ?? String(e);
}
