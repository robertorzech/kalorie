// Przechowywanie wspólnych danych w pliku JSON w repozytorium GitHub (Contents API).
// Oba telefony używają tego samego pliku, więc zmiany jednego widać u drugiego.

import type { Settings } from '../types';

export class ConflictError extends Error {}

function b64encodeUtf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function b64decodeUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function url(s: Settings): string {
  const path = s.ghPath.split('/').map(encodeURIComponent).join('/');
  return `https://api.github.com/repos/${s.ghRepo.trim()}/contents/${path}`;
}

function headers(s: Settings): HeadersInit {
  return {
    Authorization: `Bearer ${s.ghToken.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function explain(res: Response): Promise<Error> {
  let msg = '';
  try {
    msg = ((await res.json()) as { message?: string }).message ?? '';
  } catch {
    /* ignore */
  }
  if (res.status === 401) return new Error('GitHub: nieprawidłowy token.');
  if (res.status === 403) return new Error('GitHub: brak uprawnień (token potrzebuje "Contents: Read and write"). ' + msg);
  if (res.status === 404) return new Error('GitHub: nie znaleziono repozytorium (sprawdź nazwę i dostęp tokenu).');
  return new Error(`GitHub ${res.status}: ${msg}`);
}

export async function readFile(s: Settings): Promise<{ text: string; sha: string } | null> {
  const q = s.ghBranch ? `?ref=${encodeURIComponent(s.ghBranch)}` : '';
  const res = await fetch(url(s) + q, { headers: headers(s), cache: 'no-store' });
  if (res.status === 404) {
    // Plik nie istnieje (jeszcze) — ale sprawdźmy, czy repo w ogóle istnieje.
    const repo = await fetch(`https://api.github.com/repos/${s.ghRepo.trim()}`, { headers: headers(s), cache: 'no-store' });
    if (!repo.ok) throw await explain(repo);
    return null;
  }
  if (!res.ok) throw await explain(res);
  const json = (await res.json()) as { content?: string; sha: string; download_url?: string };
  if (json.content) return { text: b64decodeUtf8(json.content), sha: json.sha };
  // Pliki > 1 MB nie mają pola content — pobierz surową treść.
  const raw = await fetch(url(s) + q, {
    headers: { ...headers(s), Accept: 'application/vnd.github.raw+json' },
    cache: 'no-store',
  });
  if (!raw.ok) throw await explain(raw);
  return { text: await raw.text(), sha: json.sha };
}

export async function writeFile(s: Settings, text: string, sha: string | undefined, message: string): Promise<string> {
  const body: Record<string, string> = { message, content: b64encodeUtf8(text) };
  if (sha) body.sha = sha;
  if (s.ghBranch) body.branch = s.ghBranch;
  const res = await fetch(url(s), { method: 'PUT', headers: headers(s), body: JSON.stringify(body) });
  if (res.status === 409 || res.status === 422) throw new ConflictError('Konflikt zapisu');
  if (!res.ok) throw await explain(res);
  const json = (await res.json()) as { content: { sha: string } };
  return json.content.sha;
}
