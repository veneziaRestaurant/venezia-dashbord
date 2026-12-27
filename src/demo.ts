import { addDays, dayIn, type RawRow } from './parse';

/** Erfundene Beispieldaten für die Vorschau (?demo) – keine echten Gäste. */
const MENU: [string, number][] = [
  ['Margherita', 10.9], ['Salami', 13.5], ['Capricciosa', 15.5], ['Hawaii', 14.5], ['Toskana', 15.9],
  ['Quattro Stagioni', 14.5], ['Tonno', 14.5], ['Calzone', 13.5], ['Spaghetti Carbonara', 13.9],
  ['Lasagne al Forno', 14.9], ['Pizzabrot mit Knoblauch', 6.5], ['Griechischer Salat', 11.9],
  ['Tiramisu', 6.9], ['Coca-Cola (0,5 l)', 4.2], ['Spinaci', 13.9], ['Bruschetta', 8.5],
];
const LANG = ['de', 'de', 'de', 'de', 'en', 'en', 'nl', 'pl', 'cs'];

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function demoRows(tz: string): RawRow[] {
  const r = rng(42);
  const today = dayIn(new Date(), tz);
  const rows: RawRow[] = [];
  for (let back = 75; back >= -10; back--) {
    const rDay = addDays(today, -back);
    const dow = new Date(`${rDay}T12:00:00Z`).getUTCDay();
    const n = Math.round((dow === 5 || dow === 6 ? 7 : 4) * (0.5 + r()));
    for (let k = 0; k < n; k++) {
      const res = r() < 0.55;
      const ahead = res ? Math.floor(r() * r() * 16) : r() < 0.75 ? 0 : 1 + Math.floor(r() * 3);
      const day = addDays(rDay, ahead);
      const hour = res ? [12, 13, 18, 18, 19, 19, 19, 20, 20, 21][Math.floor(r() * 10)] : [11, 12, 12, 13, 17, 18, 18, 19, 20, 21][Math.floor(r() * 10)];
      const time = `${String(hour).padStart(2, '0')}:${['00', '15', '30', '45'][Math.floor(r() * 4)]}`;
      const recvH = Math.max(9, Math.min(21, hour - 1 - Math.floor(r() * 3)));
      const received = new Date(`${rDay}T${String(recvH).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00+01:00`);
      if (received > new Date()) { if (!res || back >= 0) continue; received.setTime(Date.now() - 3600_000 * (2 + Math.floor(r() * 24 * 14))); }
      let items = '', total = '';
      const mode = res ? 'table' : r() < 0.7 ? 'pickup' : 'dinein';
      if (!res) {
        const picks = new Map<string, number>();
        const count = 1 + Math.floor(r() * 4);
        for (let j = 0; j < count; j++) {
          const [name] = MENU[Math.floor(Math.pow(r(), 1.6) * MENU.length)];
          picks.set(name, (picks.get(name) || 0) + (r() < 0.2 ? 2 : 1));
        }
        let sum = 0;
        items = [...picks].map(([name, q]) => { sum += q * MENU.find((m) => m[0] === name)![1]; return `${q}× ${name}`; }).join(', ');
        total = `€ ${sum.toFixed(2).replace('.', ',')}`;
      }
      rows.push({
        row: rows.length + 2,
        received: received.toISOString(),
        type: res ? 'Reservierung' : 'Bestellung',
        date: '',
        time,
        items,
        total,
        persons: res || mode === 'dinein' ? String([2, 2, 2, 3, 4, 4, 5, 6, 8][Math.floor(r() * 9)]) : '',
        mode,
        lang: LANG[Math.floor(r() * LANG.length)],
        iso: day,
      });
    }
  }
  return rows;
}
