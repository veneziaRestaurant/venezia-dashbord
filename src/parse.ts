/**
 * Macht aus den Rohzeilen des Google Sheets saubere Einträge.
 *
 * Ältere Zeilen enthalten das Datum nur als Text in der Sprache des Gastes
 * („Donnerstag, 10. Dezember“, „zondag 20 december“, „Sunday 20 December 2026“),
 * teils ohne Jahr. Neuere Zeilen haben zusätzlich ein eindeutiges ISO-Datum.
 */

export interface RawRow {
  row?: number; // Zeilennummer im Sheet
  received: string;
  type: string;
  date: string;
  time: string;
  items: string;
  total: string;
  persons?: string;
  mode?: string;
  lang?: string;
  iso?: string;
}

export type Kind = 'res' | 'order';
export interface Item { qty: number; name: string }
export interface Entry {
  id: number;
  row: number | null; // Zeilennummer im Sheet (zum Löschen)
  rawReceived: string; // Eingang genau so, wie das Skript ihn liefert (Sicherheitsprüfung beim Löschen)
  kind: Kind;
  received: Date;
  receivedDay: string; // YYYY-MM-DD (Restaurant-Zeitzone)
  day: string | null; // gewünschter Tag YYYY-MM-DD
  time: string; // HH:MM
  minutes: number | null;
  items: Item[];
  total: number | null;
  persons: number | null;
  mode: '' | 'table' | 'pickup' | 'dinein';
  lang: string; // de, en, nl, pl, cs …
}

export const LANGS = ['de', 'en', 'nl', 'pl', 'cs'] as const;

const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\./g, '');

/** Monats- und Wochentagsnamen aller Sprachen der Website, direkt aus Intl erzeugt. */
const MONTHS = new Map<string, { month: number; lang: string }>();
const WEEKDAYS = new Map<string, string>();
// de-AT: „Jänner“, „Feber“ – die Website läuft in Österreich
for (const loc of [...LANGS, 'de-AT']) {
  const lang = loc.slice(0, 2);
  for (let m = 0; m < 12; m++) {
    const d = new Date(Date.UTC(2026, m, 15, 12));
    for (const opts of [{ month: 'long', day: 'numeric' }, { month: 'long' }, { month: 'short', day: 'numeric' }] as const) {
      const part = new Intl.DateTimeFormat(loc, { ...opts, timeZone: 'UTC' }).formatToParts(d).find((p) => p.type === 'month');
      if (part) { const k = strip(part.value); if (k.length > 2 && !MONTHS.has(k)) MONTHS.set(k, { month: m, lang }); }
    }
  }
  for (let i = 0; i < 7; i++) {
    const d = new Date(Date.UTC(2026, 0, 4 + i, 12));
    WEEKDAYS.set(strip(new Intl.DateTimeFormat(loc, { weekday: 'long', timeZone: 'UTC' }).format(d)), lang);
  }
}
// Englisch und Niederländisch teilen sich Monatsnamen – Wochentag entscheidet die Sprache.

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Kalendertag (YYYY-MM-DD) eines Zeitpunkts in der gegebenen Zeitzone */
export function dayIn(date: Date, tz: string) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  return p; // en-CA liefert bereits YYYY-MM-DD
}
export function minutesIn(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(date);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return (g('hour') % 24) * 60 + g('minute');
}
export function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5);

/** Liest „Donnerstag, 10. Dezember“ & Co. Das fehlende Jahr wird aus dem Eingangsdatum abgeleitet. */
export function parseDateText(text: string, receivedDay: string): { day: string | null; lang: string } {
  const t = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return { day: t, lang: '' };
  const dmY = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dmY) return { day: isoOf(+dmY[3], +dmY[2] - 1, +dmY[1]), lang: '' };

  const words = strip(t).split(/[\s,]+/).filter(Boolean);
  let month = -1, day = 0, year = 0, lang = '';
  for (const w of words) {
    if (/^\d{4}$/.test(w)) year = +w;
    else if (/^\d{1,2}$/.test(w)) day = +w;
    else if (MONTHS.has(w) && month < 0) { const m = MONTHS.get(w)!; month = m.month; lang ||= m.lang; }
    else if (WEEKDAYS.has(w)) lang = WEEKDAYS.get(w)!;
  }
  if (month < 0 || !day) return { day: null, lang };
  if (!year) {
    // Gäste wählen nur heute oder einen Tag in der Zukunft → nächstliegendes Jahr ab Eingang
    const ry = +receivedDay.slice(0, 4);
    year = ry;
    if (diffDays(isoOf(ry, month, day), receivedDay) < -2) year = ry + 1;
  }
  return { day: isoOf(year, month, day), lang };
}

/** „€ 140,40“, „€53.20“, „1.234,50 €“ → Zahl */
export function parseMoney(s: string): number | null {
  const t = s.replace(/[^\d.,-]/g, '');
  if (!t) return null;
  const lastSep = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const decimals = lastSep >= 0 && t.length - lastSep - 1 <= 2;
  const n = decimals ? Number(t.slice(0, lastSep).replace(/[.,]/g, '') + '.' + t.slice(lastSep + 1)) : Number(t.replace(/[.,]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** „2× Salami, 1× Coca-Cola light (0,5 l)“ → [{qty:2,name:'Salami'}, …] */
export function parseItems(s: string): Item[] {
  if (!s.trim()) return [];
  return s.split(/,\s*(?=\d+\s*[×x]\s)/).map((part) => {
    const m = part.trim().match(/^(\d+)\s*[×x]\s*(.+)$/);
    return m ? { qty: +m[1], name: m[2].trim() } : { qty: 1, name: part.trim() };
  }).filter((i) => i.name);
}

/** „14:15“, „19:00:00“, „7:30 PM“ → HH:MM */
function parseTime(s: string): string {
  const m = s.trim().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?/i);
  if (!m) return '';
  let h = +m[1];
  if (m[3]) { const pm = m[3].toLowerCase() === 'pm'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return `${pad(h)}:${m[2]}`;
}

/** Eingangszeitpunkt: ISO vom Skript – oder Text wie „10.12.2026 13:47:12“ */
function parseReceived(s: string): Date {
  const d = Date.parse(s);
  if (!Number.isNaN(d) && /\d{4}-\d{2}-\d{2}T/.test(s)) return new Date(d);
  const m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  return Number.isNaN(d) ? new Date(0) : new Date(d);
}

export function normalize(rows: RawRow[], tz: string): Entry[] {
  return rows
    .map((r, i): Entry | null => {
      const kind: Kind | null = r.type === 'Reservierung' ? 'res' : r.type === 'Bestellung' ? 'order' : null;
      if (!kind) return null;
      const received = parseReceived(r.received);
      const receivedDay = dayIn(received, tz);
      const fromText = parseDateText(r.date || '', receivedDay);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(r.iso || '') ? r.iso! : fromText.day;
      const time = parseTime(r.time || '');
      const persons = Number(r.persons);
      const mode = (['table', 'pickup', 'dinein'].includes(r.mode || '') ? r.mode : kind === 'res' ? 'table' : '') as Entry['mode'];
      return {
        id: i,
        row: typeof r.row === 'number' ? r.row : null,
        rawReceived: r.received,
        kind,
        received,
        receivedDay,
        day,
        time,
        minutes: time ? +time.slice(0, 2) * 60 + +time.slice(3) : null,
        items: parseItems(r.items || ''),
        total: kind === 'order' ? parseMoney(r.total || '') : null,
        persons: Number.isFinite(persons) && persons > 0 ? persons : null,
        mode,
        lang: (r.lang || '').slice(0, 2).toLowerCase() || fromText.lang || '',
      };
    })
    .filter((e): e is Entry => e !== null);
}
