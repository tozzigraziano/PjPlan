// Festività nazionali di default per paese (specifica, sezione 4: "caricate automaticamente").
// Struttura a provider estendibile: per aggiungere un paese basta registrare una funzione in PROVIDERS.
import { addDays } from './dates';

export interface NationalHoliday {
  date: string;
  name: string;
}

type HolidayProvider = (year: number) => NationalHoliday[];

const pad = (n: number): string => String(n).padStart(2, '0');
const ymd = (year: number, month: number, day: number): string => `${year}-${pad(month)}-${pad(day)}`;

/** Domenica di Pasqua (calendario gregoriano, algoritmo anonimo di Meeus/Jones/Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
}

// Festività civili/religiose nazionali italiane secondo il calendario attuale (L. 260/1949 e successive)
function italianHolidays(year: number): NationalHoliday[] {
  const easter = easterSunday(year);
  const list: NationalHoliday[] = [
    { date: ymd(year, 1, 1), name: 'Capodanno' },
    { date: ymd(year, 1, 6), name: 'Epifania' },
    { date: easter, name: 'Pasqua' },
    { date: addDays(easter, 1), name: "Lunedì dell'Angelo" },
    { date: ymd(year, 4, 25), name: 'Festa della Liberazione' },
    { date: ymd(year, 5, 1), name: 'Festa del Lavoro' },
    { date: ymd(year, 6, 2), name: 'Festa della Repubblica' },
    { date: ymd(year, 8, 15), name: 'Ferragosto' },
    { date: ymd(year, 11, 1), name: 'Ognissanti' },
    { date: ymd(year, 12, 8), name: 'Immacolata Concezione' },
    { date: ymd(year, 12, 25), name: 'Natale' },
    { date: ymd(year, 12, 26), name: 'Santo Stefano' },
  ];
  // San Francesco d'Assisi: festività nazionale ripristinata dal 2026 (L. 151/2025)
  if (year >= 2026) list.push({ date: ymd(year, 10, 4), name: "San Francesco d'Assisi" });
  return list.sort((x, y) => x.date.localeCompare(y.date));
}

const PROVIDERS: Record<string, HolidayProvider> = {
  IT: italianHolidays,
};

export const SUPPORTED_COUNTRIES = Object.keys(PROVIDERS);

/** Festività nazionali del paese (codice ISO 3166-1 alpha-2) per l'anno; null se il paese non è supportato. */
export function nationalHolidays(country: string, year: number): NationalHoliday[] | null {
  const provider = PROVIDERS[country.toUpperCase()];
  return provider ? provider(year) : null;
}
