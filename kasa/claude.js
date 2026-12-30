// Claude na własnym kluczu API, wywoływany prosto z telefonu. SDK wczytuje się dopiero przy pierwszym użyciu.
import { getSettings } from './store.js';

export const MODELS = [
  ['claude-opus-5-6', 'Opus 5.6 (najdokładniejszy)'],
  ['claude-sonnet-5-6', 'Sonnet 5.6 (tańszy)'],
  ['claude-haiku-5-5', 'Haiku 5.5 (najtańszy)'],
];

const str = { type: 'string' };
const nullable = t => ({ anyOf: [{ type: t }, { type: 'null' }] });
const obj = properties => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
export const CATEGORY_SCHEMA = obj({ items: { type: 'array', items: obj({ id: str, category: str, description: str }) } });
export const RECEIPT_SCHEMA = obj({
  isReceipt: { type: 'boolean' }, reason: nullable('string'), amount: nullable('number'), store: nullable('string'),
  date: nullable('string'), description: nullable('string'), category: nullable('string'),
  items: { type: 'array', items: obj({ name: str, price: nullable('number') }) },
});

const toBase64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1]);
  r.onerror = () => rej({ code: 'image_rejected' });
  r.readAsDataURL(blob);
});

export async function askJSON(prompt, { schema, images = [], signal, effort = 'low' }) {
  const { claudeKey, model } = getSettings();
  if (!claudeKey) throw { code: 'no_key' };
  let Anthropic;
  try { Anthropic = (await import('./vendor/anthropic.js')).default; } catch { throw { code: 'offline' }; }
  const client = new Anthropic({ apiKey: claudeKey, dangerouslyAllowBrowser: true, timeout: 90000 });
  const content = [];
  for (const b of images) content.push({ type: 'image', source: { type: 'base64', media_type: b.type, data: await toBase64(b) } });
  content.push({ type: 'text', text: prompt });
  let msg;
  try {
    msg = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      output_config: { effort, format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content }],
      // Gdy model odmówi, API samo próbuje modelu zastępczego (Haiku tego nie obsługuje).
      ...(model.startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    }, { signal });
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) throw { code: 'cancelled' };
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw { code: 'bad_key' };
    if (e instanceof Anthropic.RateLimitError) throw { code: 'rate_limited' };
    if (e instanceof Anthropic.APIConnectionError) throw { code: 'offline' };
    if (e instanceof Anthropic.APIError) throw { code: 'api_error', message: /credit balance/i.test(e.message) ? 'Na koncie Claude API skończyły się środki.' : '' };
    throw e;
  }
  if (msg.stop_reason === 'refusal') throw { code: 'refused' };
  if (msg.stop_reason !== 'end_turn') throw { code: 'bad_output' };
  try { return JSON.parse(msg.content.filter(b => b.type === 'text').map(b => b.text).join('')); }
  catch { throw { code: 'bad_output' }; }
}
