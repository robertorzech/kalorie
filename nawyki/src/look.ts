import {
  Apple, Bike, BookOpen, Brain, Brush, Code, Droplets, Dumbbell, Footprints, Guitar, HeartPulse, Languages,
  Moon, PenLine, PersonStanding, PiggyBank, Sparkles, Sun, Target, Waves, type LucideIcon,
} from 'lucide-react';

/** Kolory na jasny motyw: biały tekst jest na nich czytelny. */
export const COLORS = ['#2468e5', '#d9540b', '#c9308a', '#178a52', '#7443e6', '#0b8390', '#d92d45', '#a06a00'];
/** Te same kolory w wersji na ciemny motyw, z ciemnym tekstem. */
export const DARK_COLORS = ['#5b9dff', '#ff9142', '#f56fbd', '#35d48e', '#a58bff', '#28d0dc', '#ff7182', '#fbc02d'];
export const COLOR_NAMES = ['Niebieski', 'Pomarańczowy', 'Różowy', 'Zielony', 'Fioletowy', 'Turkusowy', 'Czerwony', 'Złoty'];

export const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  target: { icon: Target, label: 'Cel' },
  languages: { icon: Languages, label: 'Język' },
  stretch: { icon: PersonStanding, label: 'Rozciąganie' },
  dumbbell: { icon: Dumbbell, label: 'Hantle' },
  book: { icon: BookOpen, label: 'Książka' },
  walk: { icon: Footprints, label: 'Spacer' },
  bike: { icon: Bike, label: 'Rower' },
  swim: { icon: Waves, label: 'Pływanie' },
  heart: { icon: HeartPulse, label: 'Zdrowie' },
  water: { icon: Droplets, label: 'Woda' },
  food: { icon: Apple, label: 'Jedzenie' },
  sleep: { icon: Moon, label: 'Sen' },
  morning: { icon: Sun, label: 'Poranek' },
  mind: { icon: Brain, label: 'Medytacja' },
  write: { icon: PenLine, label: 'Pisanie' },
  code: { icon: Code, label: 'Kod' },
  music: { icon: Guitar, label: 'Muzyka' },
  art: { icon: Brush, label: 'Rysowanie' },
  clean: { icon: Sparkles, label: 'Porządki' },
  money: { icon: PiggyBank, label: 'Oszczędzanie' },
};
