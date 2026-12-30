# Jadłospis: rodzinny planer posiłków (PWA)

Aplikacja webowa na telefon do planowania posiłków dla rodziny (2 dorosłych + Igor, 3 lata).
Ty i żona macie ją na swoich telefonach i widzicie **ten sam plan**.

- **Tydzień:** widok całego tygodnia. Każdy dzień ma śniadanie, obiad, kolację i przekąskę oraz sumę kcal dla każdej osoby.
- **Przepisy:** wasza baza przepisów ze składnikami, krokami, kaloriami i makro oraz uwagami dla 3-latka.
- **Zakupy 🛒:** wspólna lista zakupów. Dopisujesz produkty ręcznie (np. „mleko 2 l”, ilość oddzieli się sama), odhaczasz kupione, a składniki przepisu dodasz jednym przyciskiem. Pozycje same grupują się w działy sklepu (warzywa, owoce, nabiał, mięso, przyprawy…). Jeśli coś trafi źle, stuknij ikonę przy pozycji i wybierz dział — aplikacja zapamięta to dla tej nazwy na obu telefonach. Lista synchronizuje się między telefonami tak samo jak plan.
- **Asystent ✨:** napisz albo podyktuj np. *„weź z Cookidoo przepis na racuchy z jabłkami i dodaj na sobotę na śniadanie”*. Claude wyszuka przepis w internecie, przeczyta stronę, spisze składniki i kroki, policzy kalorie i doda danie do planu. Zanim cokolwiek się zapisze, widzisz podgląd.
- **Zrzuty ekranu:** przepis z Cookidoo widoczny tylko po zalogowaniu? Zrób zrzuty ekranu (składniki i kroki), dodaj je w Asystencie (📷), a Claude odczyta z nich przepis, policzy kalorie i doda go do bazy.
- **Kalorie:** wartości są liczone na 1 porcję dorosłego. Każda osoba ma swój mnożnik porcji (Tata 1,0, Mama 0,8, Igor 0,45) i dzienny cel kcal. Można to zmienić w Ustawieniach.
- **Dla kogo:** posiłek może być dla wszystkich albo tylko dla wybranych osób, np. przekąska tylko dla Igora.

## Jak to działa

| Co | Gdzie |
|---|---|
| Aplikacja | GitHub Pages: `https://robertorzech.github.io/kalorie/` (to repo jest publiczne) |
| Wasze dane (plan + przepisy) | plik `jadlospis.json` w **osobnym, prywatnym** repo, np. `robertorzech/jadlospis-dane` |
| Synchronizacja | każdy telefon czyta i zapisuje ten plik przez GitHub API (przy starcie, po powrocie do aplikacji, co 45 s i po każdej zmianie). Przy jednoczesnych zmianach wygrywa nowsza zmiana danego wpisu, więc nic się nie gubi. |
| Asystent AI | Claude API wywoływane prosto z telefonu, na waszym kluczu |

Dane są też zapisane lokalnie, więc aplikacja działa offline i zsynchronizuje się po odzyskaniu internetu.

## Konfiguracja (jednorazowo, ok. 10 minut)

### 1. Opublikuj aplikację
Zmerguj zmiany do `main`. Workflow `.github/workflows/deploy.yml` sam zbuduje stronę i wrzuci ją na GitHub Pages
(Settings → Pages → Source = **GitHub Actions**).

### 2. Prywatne repo na dane
Na GitHubie utwórz nowe **prywatne** repozytorium, np. `jadlospis-dane`. Może być puste: aplikacja sama utworzy w nim plik `jadlospis.json`.

### 3. Token GitHub
github.com → Settings → Developer settings → **Fine-grained personal access tokens** → *Generate new token*:
- **Repository access:** *Only select repositories* → `jadlospis-dane`
- **Permissions → Repository permissions → Contents:** *Read and write*
- Expiration: np. 1 rok

Token daje dostęp **tylko** do repo z danymi.

### 4. Klucz Claude API
console.anthropic.com → API Keys → *Create key*. Koszt to zwykle kilka groszy za jeden przepis z wyszukiwaniem w internecie.
W Ustawieniach możesz wybrać tańszy model (Sonnet/Haiku).

### 5. Twój telefon
Otwórz `https://robertorzech.github.io/kalorie/` → **Ustawienia**:
- Repozytorium: `robertorzech/jadlospis-dane`
- Token GitHub: `github_pat_…`
- Klucz API Claude: `sk-ant-…`

Kropka przy tytule „Jadłospis” zrobi się zielona, kiedy synchronizacja zadziała.

### 6. Telefon żony
Ustawienia → **📲 Udostępnij link konfiguracyjny** → wyślij link żonie prywatną wiadomością.
Po otwarciu linku na jej telefonie aplikacja skonfiguruje się sama. Link zawiera token, więc nie wrzucaj go w miejsca publiczne.

### 7. Ikona na ekranie głównym
- **iPhone:** Safari → Udostępnij → *Do ekranu początkowego*
- **Android:** Chrome → menu → *Zainstaluj aplikację*

## Bonus: plan można edytować też przez Claude Code
Dane to zwykły plik JSON w repo, więc możesz poprosić Claude (np. w Claude Code) *„dodaj do jadlospis.json przepis na leczo i wstaw na czwartek na obiad”*.
Po pushu oba telefony pobiorą zmiany przy następnej synchronizacji.

Format: `recipes`, `plan`, `members`, `shopping` i `shoppingCats` to słowniki `id → obiekt`, każdy obiekt ma `updatedAt` (ms). Typy są w `src/types.ts`.

## Druga aplikacja: Nawyki

W katalogu `nawyki/` jest osobna aplikacja PWA do nawyków dziennych i tygodniowych. Publikuje się razem z Jadłospisem pod adresem
`https://robertorzech.github.io/kalorie/nawyki/`. Dane trzyma tylko na telefonie (localStorage); kopię zapisuje się i wczytuje w Ustawieniach.
Lokalnie: `npm run dev:nawyki` → `http://localhost:5174/nawyki/`.

`npm run build:artefakt` buduje tę samą aplikację jako jeden plik `dist-artefakt/index.html` do opublikowania jako artefakt na claude.ai.
Tam dane są w prywatnej bazie artefaktu (`nawyki/src/cloud.ts`), a nie w telefonie.

## Trzecia aplikacja: Grosz do grosza

W katalogu `kasa/` jest domowy budżet (PWA, bez kroku budowania). Publikuje się razem z Jadłospisem pod adresem
`https://robertorzech.github.io/kalorie/kasa/`. W tym repo jest tylko kod: wydatki są w telefonie (localStorage), a po włączeniu
synchronizacji także w pliku `grosz.json` w osobnym, **prywatnym** repo (publicznego aplikacja nie przyjmie).

- **iPhone:** aplikacja z ekranu głównego ma osobną pamięć niż Safari, więc kopię, klucz i token wpisuj już w niej.
- **Claude (opcjonalnie):** klucz API włącza kategorie od Claude i odczyt paragonów; bez niego działają słowa kluczowe. Domyślny Opus 5.6 wymaga 30-dniowego przechowywania danych po stronie API; model można zmienić.
- **Synchronizacja (opcjonalnie):** prywatne repo, np. `grosz-dane`, i fine-grained token tylko do niego z *Contents: Read and write*.
- Pliki: `app.js` (interfejs), `store.js` (zapis i synchronizacja), `claude.js` (zapytania do Claude), `sw.js` (offline; nowy plik dopisz do `FILES` i podnieś numer `CACHE`).
- `vendor/anthropic.js` to oficjalne SDK (Apache-2.0), odświeżane przez `npm run build:kasa-sdk`.

## Uruchomienie lokalne

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/
```

## Struktura

```
src/
├─ App.tsx                    # zakładki + okna
├─ types.ts                   # Recipe, PlanEntry, Member, Settings
├─ lib/
│  ├─ store.ts                # stan, zapis lokalny, scalanie, synchronizacja, link konfiguracyjny
│  ├─ github.ts               # odczyt i zapis pliku przez GitHub Contents API
│  ├─ claude.ts               # asystent: web search + web fetch + narzędzie zapisz_przepis
│  ├─ nutrition.ts            # kcal na osobę i na dzień
│  ├─ categories.ts           # działy listy zakupów i automatyczne przypisanie
│  ├─ dates.ts                # tygodnie, polskie nazwy dni
│  └─ speech.ts               # dyktowanie (Web Speech API)
└─ components/
   ├─ WeekView.tsx            # dashboard tygodniowy
   ├─ PlanSheets.tsx          # dodawanie i edycja posiłku w planie
   ├─ Recipes.tsx             # lista, szczegóły i edytor przepisu
   ├─ AssistantView.tsx       # asystent AI
   ├─ ShoppingView.tsx        # wspólna lista zakupów
   ├─ SettingsView.tsx        # rodzina, synchronizacja, klucz API, kopia
   └─ ui.tsx                  # wspólne elementy
```

## Uwagi
- **Cookidoo** pokazuje bez logowania zwykle tylko część przepisu. Asystent bierze to, co jest dostępne, uzupełnia resztę i zaznacza to w „Uwagach AI”. Pełny przepis dodasz przez zrzuty ekranu. Aplikacja celowo nie loguje się do Cookidoo.
- **Klucz Claude dla żony:** link konfiguracyjny może zawierać Twój klucz (opcja „Dołącz klucz API Claude”). Wtedy koszty idą na Twoje konto. Warto ustawić limit wydatków w console.anthropic.com → Limits.
- Kalorie to **szacunek** na podstawie składników.
- Uwagi dla Igora (sól, cukier, ryzyko zadławienia) są podpowiedzią, a nie poradą dietetyczną.
