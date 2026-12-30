// Kategorie listy zakupów + automatyczne przypisanie po słowach kluczowych (offline, bez AI).
// Wygrywa NAJDŁUŻSZE dopasowanie, więc "masło orzechowe" trafia do słoików, a nie do nabiału,
// a "papryka słodka" do przypraw, a nie do warzyw.

export type CategoryId =
  | 'warzywa'
  | 'owoce'
  | 'pieczywo'
  | 'nabial'
  | 'mieso'
  | 'wedliny'
  | 'sypkie'
  | 'sloiki'
  | 'przyprawy'
  | 'mrozonki'
  | 'slodycze'
  | 'napoje'
  | 'dziecko'
  | 'chemia'
  | 'inne';

/** Kolejność = kolejność alejek w typowym sklepie. */
export const CATEGORIES: { id: CategoryId; label: string; emoji: string }[] = [
  { id: 'warzywa', label: 'Warzywa', emoji: '🥦' },
  { id: 'owoce', label: 'Owoce', emoji: '🍎' },
  { id: 'pieczywo', label: 'Pieczywo', emoji: '🍞' },
  { id: 'nabial', label: 'Nabiał i jajka', emoji: '🥛' },
  { id: 'mieso', label: 'Mięso i ryby', emoji: '🥩' },
  { id: 'wedliny', label: 'Wędliny', emoji: '🥓' },
  { id: 'sypkie', label: 'Kasze, makarony, płatki', emoji: '🌾' },
  { id: 'sloiki', label: 'Słoiki, puszki, sosy', emoji: '🥫' },
  { id: 'przyprawy', label: 'Przyprawy', emoji: '🧂' },
  { id: 'mrozonki', label: 'Mrożonki', emoji: '🧊' },
  { id: 'slodycze', label: 'Słodycze i przekąski', emoji: '🍫' },
  { id: 'napoje', label: 'Napoje', emoji: '🧃' },
  { id: 'dziecko', label: 'Dla Igora', emoji: '🧸' },
  { id: 'chemia', label: 'Chemia i dom', emoji: '🧴' },
  { id: 'inne', label: 'Inne', emoji: '🛍️' },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, (typeof CATEGORIES)[number]>;

// Słowa kluczowe to początki wyrazów (dopasowanie od początku słowa), więc "pomidor" łapie też "pomidory", "pomidorki".
const KEYWORDS: Record<Exclude<CategoryId, 'inne'>, string[]> = {
  warzywa: [
    'pomidor', 'ogór', 'ogorek', 'papryk', 'cukini', 'brokuł', 'brokul', 'marchew', 'marchw', 'rzodkiew', 'kapust', 'seler', 'kalafior',
    'szparag', 'bakłażan', 'dyni', 'dynia', 'pieczark', 'grzyb', 'boczniak', 'cebul', 'czosn', 'por ', 'pory', 'ziemniak', 'batat', 'burak', 'buraczk',
    'sałat', 'salat', 'rukol', 'roszponk', 'szpinak', 'jarmuż', 'jarmuz', 'miks sałat', 'kiełk', 'natk', 'pietruszk', 'koperek', 'koper',
    'szczypior', 'bazylia świeża', 'kolendra świeża', 'mięta świeża', 'awokado', 'kukurydza kolba', 'fasolka szparagowa', 'groszek cukrowy',
    'rabarbar', 'imbir', 'chrzan korzeń', 'topinambur', 'pak choi', 'kalarepa', 'rzepa ', 'rzepy', 'brukselk', 'warzywa ',
  ],
  owoce: [
    'jabł', 'jabl', 'gruszk', 'banan', 'pomarańcz', 'pomarancz', 'mandaryn', 'cytryn', 'limonk', 'grejpfrut', 'kiwi', 'mango', 'marakuj',
    'ananas', 'malin', 'truskaw', 'borówk', 'borowk', 'jagod', 'porzeczk', 'agrest', 'czereśn', 'czeresn', 'wiśni', 'wisni', 'śliwk', 'sliwk',
    'brzoskw', 'nektaryn', 'morel', 'winogr', 'arbuz', 'melon', 'granat', 'kaki', 'figi', 'daktyl', 'rodzynk', 'żurawin', 'zurawin', 'owoc',
  ],
  pieczywo: [
    'chleb', 'bułk', 'bulk', 'bagietk', 'tortill', 'pita', 'wrap', 'pinsa', 'grahamk', 'rogal', 'chałk', 'chalk', 'pieczyw', 'kajzerk',
    'tost ', 'chleb tostowy', 'pumpernikiel', 'wafle ryżowe', 'wafle ryzowe', 'pieczywo chrupkie', 'drożdżówk',
  ],
  nabial: [
    'mleko', 'jogurt', 'skyr', 'kefir', 'maślank', 'maslank', 'śmietan', 'smietan', 'twaróg', 'twarog', 'serek', 'ser ', 'sery', 'mozzarell',
    'burrat', 'parmezan', 'grana padano', 'feta', 'halloumi', 'ricotta', 'mascarpone', 'cheddar', 'gouda', 'masło', 'maslo', 'jaj', 'margaryn',
    'pudding', 'deser mleczny', 'serek wiejski', 'homogeniz', 'danonk', 'actimel', 'skyr waniliowy', 'jogurt waniliowy',
  ],
  mieso: [
    'kurczak', 'pierś', 'piers', 'indyk', 'mięso', 'mieso', 'mielon', 'schab', 'polędwic', 'poledwic', 'wołow', 'wolow', 'wieprz', 'karkówk',
    'karkowk', 'boczek surowy', 'udk', 'skrzydeł', 'skrzydel', 'filet', 'stek', 'rostbef', 'łopatk', 'lopatk', 'żeberk', 'zeberk', 'wątrób',
    'ryba', 'ryby', 'łosoś', 'losos', 'dorsz', 'mintaj', 'pstrąg', 'pstrag', 'tuńczyk świeży', 'krewetk', 'śledź', 'sledz', 'makrel',
    'halibut', 'morszczuk', 'sandacz', 'kaczk', 'jagnięc', 'cielęc', 'tofu',
  ],
  wedliny: [
    'szynk', 'wędlin', 'wedlin', 'kiełbas', 'kielbas', 'parówk', 'parowk', 'salami', 'kabanos', 'boczek', 'polędwica sopocka', 'pasztet',
    'baleron', 'mortadel', 'chorizo', 'prosciutto', 'szynka parmeńska', 'szynka z ', 'polędwica z ', 'kiełbasa z ', 'pierś z indyka wędzon',
  ],
  sypkie: [
    'płatki', 'platki', 'owsian', 'musli', 'granol', 'kasz', 'ryż', 'ryz', 'makaron', 'spaghetti', 'penne', 'mąk', 'mak ', 'komosa', 'quinoa',
    'kuskus', 'bulgur', 'amarantus', 'otręb', 'otreb', 'nasiona chia', 'chia', 'siemię', 'siemie', 'sezam', 'pestki', 'słonecznik', 'slonecznik',
    'orzech', 'migdał', 'migdal', 'nerkowc', 'pistacj', 'wiórki', 'wiorki', 'cukier', 'erytrol', 'ksylitol', 'bułka tarta', 'proszek do pieczenia',
    'drożdże', 'drozdze', 'soczewic', 'ciecierzyc', 'fasola sucha', 'groch', 'kakao', 'odżywka', 'odzywka', 'białko serwatk', 'kawa', 'herbat',
  ],
  sloiki: [
    'passat', 'pomidory z puszki', 'pomidory krojone', 'koncentrat', 'przecier', 'ketchup', 'majonez', 'musztard', 'sos', 'hummus', 'pesto',
    'oliwa', 'olej', 'ocet', 'miód', 'miod', 'syrop', 'dżem', 'dzem', 'konfitur', 'masło orzechowe', 'maslo orzechowe', 'krem orzechowy',
    'nutella', 'mleczko kokosowe', 'mleko kokosowe', 'kukurydza', 'groszek konserw', 'fasola z puszki', 'ciecierzyca z puszki', 'tuńczyk',
    'tunczyk', 'oliwki', 'kapary', 'ogórki kiszone', 'ogorki kiszone', 'pomidory suszone', 'bulion', 'kostka rosołowa', 'puszk', 'słoik', 'konserw',
    'sos sojowy', 'sos barbecue', 'passata', 'passata pomidorowa', 'przecier pomidorowy', 'sos pomidorowy', 'bulion warzywny',
  ],
  przyprawy: [
    'sól', 'sol ', 'pieprz', 'papryka słodka', 'papryka ostra', 'papryka wędzona', 'papryka mielona', 'oregano', 'bazylia suszona', 'bazylia',
    'tymianek', 'rozmaryn', 'majeranek', 'kumin', 'kmin', 'kurkum', 'curry', 'cynamon', 'gałka', 'galka', 'goździk', 'gozdzik', 'liść laurow',
    'ziele angielsk', 'chili', 'przypraw', 'gyros', 'czosnek granulowany', 'czosnek suszony', 'imbir mielony', 'wanilia ', 'ekstrakt', 'zioła',
    'ziola', 'lubczyk', 'estragon', 'kardamon', 'anyż', 'gałka muszkatołowa', 'cukier waniliowy', 'laska wanilii',
  ],
  mrozonki: ['mrożon', 'mrozon', 'lody', 'lód', 'kostki lodu', 'pierogi mrożone', 'frytki', 'pizza mrożona', 'warzywa na patelnię', 'mrożone warzywa', 'warzywa mrożone', 'mrożone owoce', 'owoce mrożone'],
  slodycze: [
    'czekolad', 'baton', 'ciastk', 'ciast', 'herbatnik', 'żelk', 'zelk', 'cukierk', 'chips', 'paluszk', 'krakers', 'popcorn', 'wafel', 'wafelk',
    'biszkopt', 'chrupki', 'owolowo', 'mus owocowy', 'deser',
  ],
  napoje: ['woda', 'sok ', 'soki', 'sok pomarańczowy', 'sok jabłkowy', 'sok wieloowocowy', 'sok multiwitamina', 'sok pomidorowy', 'sok marchwiowy', 'napój', 'napoj', 'cola', 'lemoniad', 'piwo', 'wino', 'kompot', 'napój roślinny', 'mleko roślinne', 'mleko owsiane', 'mleko migdałowe', 'izoton'],
  dziecko: ['pielusz', 'pieluch', 'pampers', 'chusteczki nawilżane', 'kaszka', 'słoiczek', 'sloiczek', 'mus dla dzieci', 'bobovita', 'mleko modyfikowane', 'kubuś', 'kubus', 'danio'],
  chemia: [
    'papier toalet', 'ręczni', 'reczni', 'chusteczk', 'płyn', 'plyn', 'proszek do prania', 'kapsułki', 'kapsulki', 'tabletki do zmyw', 'mydło',
    'mydlo', 'szampon', 'żel pod prysznic', 'zel pod prysznic', 'pasta do zębów', 'pasta do zebow', 'szczoteczk', 'gąbk', 'gabk', 'worki',
    'folia', 'papier do pieczenia', 'zmywak', 'odplamiacz', 'domestos', 'baterie', 'żarówk', 'zarowk', 'dezodorant',
  ],
};

export function normalizeName(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

const INDEX: { kw: string; cat: CategoryId }[] = Object.entries(KEYWORDS)
  .flatMap(([cat, kws]) => kws.map((kw) => ({ kw: kw.toLowerCase(), cat: cat as CategoryId })))
  .sort((a, b) => b.kw.trimEnd().length - a.kw.trimEnd().length);

/** Zgaduje kategorię po nazwie produktu. */
export function guessCategory(name: string): CategoryId {
  // "maliny świeże lub mrożone" to wciąż maliny
  const clean = normalizeName(name).replace(/,?\s*(śwież[eya]|mrożon[eya])\s+lub\s+(śwież[eya]|mrożon[eya])/g, '');
  const hay = ' ' + clean + ' ';
  for (const { kw, cat } of INDEX) {
    // dopasowanie od początku wyrazu; słowo kluczowe zakończone spacją musi być całym wyrazem
    if (hay.includes(' ' + kw)) return cat;
  }
  return 'inne';
}

/** Kategoria pozycji: ręczny wybór > zapamiętany wybór dla tej nazwy > słownik. */
export function categoryOf(
  item: { name: string; category?: string },
  learned: Record<string, { category: string; deleted?: boolean }> | undefined,
): CategoryId {
  const valid = (c?: string): c is CategoryId => !!c && c in CATEGORY;
  if (valid(item.category)) return item.category;
  const rule = learned?.[normalizeName(item.name)];
  if (rule && !rule.deleted && valid(rule.category)) return rule.category;
  return guessCategory(item.name);
}
