# Kalorie — Voice Calorie Tracker (PWA)

Personal calorie tracker. Tap mic → say what you ate in Polish → tap stop → Claude returns kcal/macros → counter updates.

## Stack

- React 19 + TypeScript + Vite 6
- `vite-plugin-pwa` (Workbox) — installable to Home Screen, offline shell
- Web Speech API (`webkitSpeechRecognition`) — native browser STT, free, Polish supported
- Anthropic SDK (browser mode) → Claude Haiku 4.5 by default
- IndexedDB (via `idb`) for meals, localStorage for settings + API key

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # outputs dist/
npm run preview      # serves the built dist on local network
```

Open the dev URL on your phone (same Wi-Fi). The dev server binds to `0.0.0.0`. Microphone in browsers needs **HTTPS** — for phone testing use `npm run preview` together with a tunnel (`cloudflared tunnel --url http://localhost:4173`), or deploy to GitHub Pages and use the live URL.

## First-time setup

1. Open Settings (gear icon).
2. Paste your Claude API key. Get one at [console.anthropic.com](https://console.anthropic.com). Cost: roughly $0.0002 per meal on Haiku 4.5.
3. Adjust daily targets (kcal, protein, carbs, fat).
4. Pick model (Haiku 4.5 recommended — fast, cheap, accurate enough).
5. Back to home → tap mic → speak.

## Deploy to GitHub Pages

```bash
# 1. Push to a GitHub repo, e.g. github.com/you/kalorie
# 2. Build with the repo name as base path:
BASE_PATH=/kalorie/ npm run build
# 3. Push the dist/ folder to a gh-pages branch, or use the workflow below.
```

`.github/workflows/deploy.yml`:

```yaml
name: deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: BASE_PATH=/${{ github.event.repository.name }}/ npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

In repo Settings → Pages, set Source = "GitHub Actions".

## Install on iPhone

1. Open the GitHub Pages URL in **Safari** (not Chrome — Chrome on iOS can't install PWAs).
2. Share button → **Add to Home Screen**.
3. Tap the icon on the home screen. It runs full-screen, no Safari chrome.
4. First time you tap the mic, iOS asks for microphone permission. Allow.

Requires iOS 16.4+ for microphone access inside an installed PWA.

## Install on Android

Chrome → menu → "Install app" / "Add to Home Screen". Mic works out of the box.

## Data & backup

- All data lives in **IndexedDB** on your device. Nothing synced to a server.
- **iOS Safari can wipe IndexedDB** if you don't open the PWA for ~7 days. Settings → "Eksportuj JSON" periodically and save to iCloud Files / share to yourself.
- "Importuj backup" restores from a JSON file.
- "Wyczyść wszystkie dane" wipes everything irreversibly.

## Voice flow

```
[mic button tap]
  ↓ (browser asks for mic permission first time)
[webkitSpeechRecognition starts, lang=pl-PL]
  ↓
[live transcript shown, timer ticks]
  ↓ ("Koniec" button)
[final transcript → Claude Messages API with JSON-only system prompt]
  ↓
[parsed result: kcal, protein, carbs, fat, items, confidence, note]
  ↓
[saved to IndexedDB, counter updated, haptic feedback]
```

If Claude isn't sure (e.g. "kanapka" with no grams), it returns `confidence < 0.6` and a `note` explaining the assumption. The meal shows a ⚠ icon and the kcal is prefixed with `~`. Tap it to open the portion editor — slider adjusts portion, kcal/macros scale linearly.

## File map

```
src/
├─ App.tsx                       # tab shell + bottom nav
├─ main.tsx                      # entry, SW registration
├─ types.ts                      # Meal, Settings types
├─ styles.css                    # all design tokens + components
├─ lib/
│  ├─ db.ts                      # IndexedDB CRUD via idb
│  ├─ storage.ts                 # settings in localStorage, date helpers
│  ├─ speech.ts                  # Web Speech API wrapper
│  └─ claude.ts                  # Anthropic SDK call + JSON prefill + parse
└─ components/
   ├─ Home.tsx                   # counter, macros, meals list, mic button
   ├─ RecordingOverlay.tsx       # full-screen mic overlay during recording
   ├─ MealEditModal.tsx          # bottom-sheet portion slider
   ├─ History.tsx                # period tabs, average card, day list
   └─ SettingsView.tsx           # targets, API key, export/import, reset
```

## Known gotchas

- **Web Speech needs network** on iOS — Apple's STT runs on Apple servers, not locally.
- **CORS** Anthropic API allows direct browser calls when `dangerouslyAllowBrowser: true` is set on the SDK; if you ever see CORS errors, swap to a Cloudflare Worker proxy.
- **Service worker caches aggressively** after deploy. If you push a new version and the app doesn't update, force-refresh Safari (close tab + relaunch from home screen).
- **Day rollover** happens at local midnight based on the device clock. No timezone surprises as long as you don't fly across time zones mid-meal.

## Costs

Haiku 4.5 input/output around $1/$5 per million tokens. A meal call is ~150 input + ~120 output ≈ $0.0008/meal. 10 meals × 30 days = $0.24/month. Web Speech and GitHub Pages are free.
