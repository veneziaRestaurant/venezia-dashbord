import { addDays, diffDays, type Entry } from './parse';

export interface Period { from: string; to: string; days: number }

export function periodOf(range: number | 'all', today: string, entries: Entry[]): Period {
  if (range === 'all') {
    const first = entries.reduce((m, e) => (e.receivedDay < m ? e.receivedDay : m), today);
    return { from: first, to: today, days: diffDays(today, first) + 1 };
  }
  return { from: addDays(today, -(range - 1)), to: today, days: range };
}
export const previous = (p: Period): Period => ({ from: addDays(p.from, -p.days), to: addDays(p.from, -1), days: p.days });
export const inPeriod = (e: Entry, p: Period) => e.receivedDay >= p.from && e.receivedDay <= p.to;

export interface Kpis {
  res: number;
  orders: number;
  guests: number;
  guestsKnown: number;
  revenue: number;
  avgOrder: number | null;
  leadDays: number | null;
}

export function kpis(list: Entry[]): Kpis {
  const res = list.filter((e) => e.kind === 'res');
  const orders = list.filter((e) => e.kind === 'order');
  const withP = list.filter((e) => e.persons);
  const priced = orders.filter((e) => e.total != null);
  const revenue = priced.reduce((s, e) => s + (e.total || 0), 0);
  const leads = res.filter((e) => e.day).map((e) => Math.max(0, diffDays(e.day!, e.receivedDay)));
  return {
    res: res.length,
    orders: orders.length,
    guests: withP.reduce((s, e) => s + (e.persons || 0), 0),
    guestsKnown: withP.length,
    revenue,
    avgOrder: priced.length ? revenue / priced.length : null,
    leadDays: leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null,
  };
}

export interface DayBucket { key: string; res: number; order: number; revenue: number }

/** Eingänge pro Kalendertag im Zeitraum (lückenlos, auch Tage ohne Anfrage) */
export function perDay(list: Entry[], p: Period): DayBucket[] {
  const map = new Map<string, DayBucket>();
  for (let d = p.from; d <= p.to; d = addDays(d, 1)) map.set(d, { key: d, res: 0, order: 0, revenue: 0 });
  for (const e of list) {
    const b = map.get(e.receivedDay);
    if (!b) continue;
    if (e.kind === 'res') b.res++; else { b.order++; b.revenue += e.total || 0; }
  }
  return [...map.values()];
}

/** Wochentag (Mo=0 … So=6) des gewünschten Termins */
export const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

export function perWeekday(list: Entry[]) {
  const out = Array.from({ length: 7 }, (_, i) => ({ key: String(i), res: 0, order: 0 }));
  for (const e of list) if (e.day) { const b = out[weekdayOf(e.day)]; if (e.kind === 'res') b.res++; else b.order++; }
  return out;
}

export const HOURS = Array.from({ length: 12 }, (_, i) => 11 + i); // 11–22 Uhr

/** Stoßzeiten: Wochentag × Stunde des gewünschten Termins */
export function heat(list: Entry[]) {
  const grid = Array.from({ length: 7 }, () => HOURS.map(() => 0));
  for (const e of list) {
    if (!e.day || e.minutes == null) continue;
    const h = Math.floor(e.minutes / 60);
    const col = Math.min(HOURS.length - 1, Math.max(0, h - HOURS[0]));
    grid[weekdayOf(e.day)][col]++;
  }
  return grid;
}

export function topDishes(list: Entry[], limit = 10) {
  const map = new Map<string, number>();
  for (const e of list) for (const i of e.items) map.set(i.name, (map.get(i.name) || 0) + i.qty);
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return { total, rows: [...map].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, qty]) => ({ name, qty })) };
}

export function countBy<T extends string>(list: Entry[], key: (e: Entry) => T) {
  const map = new Map<T, number>();
  for (const e of list) map.set(key(e), (map.get(key(e)) || 0) + 1);
  return [...map].sort((a, b) => b[1] - a[1]);
}
