import '@fontsource-variable/cormorant-garamond/wght.css';
import '@fontsource-variable/inter/wght.css';
import './style.css';

import { clearSession, deleteRow, fetchRows, KeyError, loadConfig, readSession, saveSession, type Config, type Session } from './api';
import { esc, hbars, heatmap, installTooltip, segmented, sparkline, stackedColumns } from './charts';
import { demoRows } from './demo';
import { addDays, dayIn, diffDays, minutesIn, normalize, type Entry } from './parse';
import { countBy, heat, HOURS, inPeriod, kpis, perDay, periodOf, perWeekday, previous, topDishes, type Kpis } from './stats';

/* ------------------------------------------------------------------ Zustand */
const app = document.getElementById('app')!;
const demo = new URLSearchParams(location.search).has('demo');
let cfg: Config;
let session: Session | null = null;
let entries: Entry[] = [];
let tz = 'Europe/Vienna';
let lastLoad: Date | null = null;
let loadError = '';
let timer = 0;

const ui = {
  agenda: 'today' as 'today' | 'tomorrow' | 'week' | 'all' | string, // oder ein Tag YYYY-MM-DD
  range: 30 as number | 'all',
  query: '',
  tableLimit: 40,
};

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const LANG_NAMES: Record<string, string> = { de: 'Deutsch', en: 'Englisch', nl: 'Niederländisch', pl: 'Polnisch', cs: 'Tschechisch', ar: 'Arabisch', '': 'Unbekannt' };
const LANG_COLORS = ['var(--res)', 'var(--order)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--neutral)'];
const eur = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
const eur0 = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 1 });

const today = () => dayIn(new Date(), tz);
const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('de-AT', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const fmtTime = (d: Date) => new Intl.DateTimeFormat('de-AT', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d);
const fmtStamp = (d: Date) => new Intl.DateTimeFormat('de-AT', { timeZone: tz, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
const relDay = (iso: string) => {
  const d = diffDays(iso, today());
  return d === 0 ? 'Heute' : d === 1 ? 'Morgen' : d === -1 ? 'Gestern' : fmtDay(iso, { weekday: 'long' });
};

/* -------------------------------------------------------------------- Icons */
const icon = {
  table: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5h17M6 9.5 4.5 19M18 9.5l1.5 9.5M12 9.5V19M8.5 19h7M7 5.5c1.5-1.3 3.2-2 5-2s3.5.7 5 2"/></svg>',
  bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" /></svg>',
  people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.3a3 3 0 0 1 0 5.6M17.5 13.6A5 5 0 0 1 20.5 19"/></svg>',
  euro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6.5A7 7 0 1 0 18 17.5M4 10.5h9M4 13.5h9"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
};

/* -------------------------------------------------------------- Hell/Dunkel */
function toggleTheme() {
  const dark = isDark();
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('venezia-dashboard-theme', dark ? 'light' : 'dark'); } catch { /* egal */ }
  render();
}
const isDark = () => document.documentElement.dataset.theme
  ? document.documentElement.dataset.theme === 'dark'
  : matchMedia('(prefers-color-scheme: dark)').matches;

/* ---------------------------------------------------------------- Anmelden */
function renderLogin(message = '') {
  clearInterval(timer);
  app.innerHTML = `
  <main class="login">
    <div class="login-card">
      <div class="brand-mark big">V</div>
      <p class="eyebrow">Pizzeria · Restaurant</p>
      <h1 class="display">${esc(cfg.restaurant)} <em>Dashboard</em></h1>
      <p class="muted">Reservierungen, Bestellungen und Statistiken auf einen Blick.</p>
      <form id="login" class="form" autocomplete="off">
        <label class="${cfg.apiUrl ? 'hidden' : ''}">
          <span>Apps-Script-Adresse</span>
          <input name="apiUrl" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(session?.apiUrl || cfg.apiUrl)}" ${cfg.apiUrl ? '' : 'required'} />
        </label>
        <label>
          <span>Dashboard-Schlüssel</span>
          <input name="key" type="password" placeholder="Schlüssel aus dem Apps Script" required minlength="8" autocomplete="current-password" />
        </label>
        ${message ? `<p class="error" role="alert">${esc(message)}</p>` : ''}
        <button class="btn primary" type="submit">Anmelden</button>
      </form>
      <p class="login-foot"><a href="?demo">Demo mit Beispieldaten ansehen</a></p>
    </div>
  </main>`;
  const form = document.getElementById('login') as HTMLFormElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const s = { apiUrl: String(fd.get('apiUrl') || cfg.apiUrl).trim(), key: String(fd.get('key') || '').trim() };
    const btn = form.querySelector('button')!;
    btn.disabled = true;
    btn.textContent = 'Wird geprüft …';
    try {
      const data = await fetchRows(s);
      session = s;
      saveSession(s);
      ingest(data.rows, data.timezone);
      start();
    } catch (err) {
      renderLogin(err instanceof KeyError ? 'Der Schlüssel stimmt nicht.' : err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.');
    }
  });
}

/* ------------------------------------------------------------------- Daten */
function ingest(rows: Parameters<typeof normalize>[0], timezone?: string) {
  tz = timezone || cfg.timezone;
  entries = normalize(rows, tz);
  lastLoad = new Date();
  loadError = '';
}

async function reload() {
  if (demo) { ingest(demoRows(cfg.timezone)); render(); return; }
  if (!session) return;
  document.querySelector('.refresh')?.classList.add('spin');
  try {
    const data = await fetchRows(session);
    ingest(data.rows, data.timezone);
  } catch (err) {
    if (err instanceof KeyError) { clearSession(); session = null; renderLogin('Der Schlüssel wurde geändert. Bitte neu anmelden.'); return; }
    loadError = 'Aktualisierung fehlgeschlagen – es werden die zuletzt geladenen Daten gezeigt.';
  }
  render();
}

function start() {
  render();
  clearInterval(timer);
  timer = window.setInterval(reload, Math.max(1, cfg.refreshMinutes) * 60_000);
}

/* ----------------------------------------------------------------- Ansicht */
function agendaList(): { title: string; days: string[] } {
  const t = today();
  switch (ui.agenda) {
    case 'today': return { title: 'Heute', days: [t] };
    case 'tomorrow': return { title: 'Morgen', days: [addDays(t, 1)] };
    case 'week': return { title: 'Nächste 7 Tage', days: Array.from({ length: 7 }, (_, i) => addDays(t, i)) };
    case 'all': {
      const days = [...new Set(entries.filter((e) => e.day && e.day >= t).map((e) => e.day!))].sort();
      return { title: 'Alles Kommende', days };
    }
    default: return { title: fmtDay(ui.agenda), days: [ui.agenda] };
  }
}

const byTime = (a: Entry, b: Entry) => (a.minutes ?? 9999) - (b.minutes ?? 9999) || a.received.getTime() - b.received.getTime();

function entryRow(e: Entry, nowMin: number | null) {
  const past = nowMin != null && e.minutes != null && e.minutes + 30 < nowMin;
  const what = e.kind === 'res'
    ? `<span class="what">Tisch${e.persons ? ` für <b>${e.persons}</b> ${e.persons === 1 ? 'Person' : 'Personen'}` : ''}</span>`
    : `<span class="what">${e.items.length ? e.items.map((i) => `<span class="dish">${i.qty}× ${esc(i.name)}</span>`).join('') : 'Bestellung'}</span>`;
  const modeLabel = e.kind === 'order' ? (e.mode === 'dinein' ? `Vor Ort${e.persons ? ` · ${e.persons} P.` : ''}` : e.mode === 'pickup' ? 'Abholung' : 'Bestellung') : 'Reservierung';
  return `<li class="entry ${e.kind}${past ? ' past' : ''}">
    <time class="slot">${e.time || '–'}</time>
    <span class="dot ${e.kind}" aria-hidden="true">${e.kind === 'res' ? icon.table : icon.bag}</span>
    <div class="entry-body">
      <span class="entry-type">${modeLabel}${e.lang && e.lang !== 'de' ? ` <span class="lang">${e.lang.toUpperCase()}</span>` : ''}</span>
      ${what}
    </div>
    ${e.total != null ? `<span class="amount">${eur.format(e.total)}</span>` : ''}
    <span class="received" title="Eingegangen am ${fmtStamp(e.received)}">${fmtStamp(e.received)}</span>
    ${delBtn(e)}
  </li>`;
}

function delBtn(e: Entry) {
  if (e.row == null) return '';
  const what = e.kind === 'res' ? 'Reservierung' : 'Bestellung';
  return `<button class="del" data-del="${e.id}" aria-label="${what} ${e.day ? fmtDay(e.day, { day: 'numeric', month: 'long' }) : ''} ${e.time} löschen" title="Eintrag löschen">${icon.trash}</button>`;
}

/* ------------------------------------------------------------- Löschen */
let pendingDelete: Entry | null = null;
function askDelete(e: Entry) {
  pendingDelete = e;
  let dlg = document.getElementById('confirm') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'confirm';
    dlg.className = 'confirm';
    document.body.append(dlg);
    dlg.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t === dlg || t.closest('[data-cancel]')) dlg!.close();
      else if (t.closest('[data-confirm]')) confirmDelete(dlg!);
    });
  }
  const what = e.kind === 'res'
    ? `Reservierung${e.persons ? ` für ${e.persons} Personen` : ''}`
    : `Bestellung${e.items.length ? `: ${e.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}` : ''}${e.total != null ? ` (${eur.format(e.total)})` : ''}`;
  dlg.innerHTML = `<div class="confirm-in">
    <span class="confirm-icon">${icon.trash}</span>
    <h3>Eintrag löschen?</h3>
    <p><b>${esc(what)}</b></p>
    <p class="muted small">Termin ${e.day ? fmtDay(e.day) : '–'} ${e.time} · Eingang ${fmtStamp(e.received)}</p>
    <p class="muted small">Die Zeile wird endgültig aus dem Google Sheet entfernt. Das lässt sich nicht rückgängig machen.</p>
    <p class="error hidden" role="alert"></p>
    <div class="confirm-actions">
      <button class="btn ghost" data-cancel autofocus>Abbrechen</button>
      <button class="btn danger" data-confirm>Endgültig löschen</button>
    </div></div>`;
  dlg.showModal();
}

async function confirmDelete(dlg: HTMLDialogElement) {
  const e = pendingDelete;
  if (!e || e.row == null) return;
  const btn = dlg.querySelector<HTMLButtonElement>('[data-confirm]')!;
  const err = dlg.querySelector<HTMLElement>('.error')!;
  btn.disabled = true;
  btn.textContent = 'Wird gelöscht …';
  try {
    if (demo) {
      entries = entries.filter((x) => x !== e);
    } else {
      await deleteRow(session!, e.row, e.rawReceived);
      await reload();
    }
    dlg.close();
    pendingDelete = null;
    render();
    toast('Eintrag gelöscht.');
  } catch (ex) {
    if (ex instanceof KeyError) { dlg.close(); clearSession(); session = null; renderLogin('Bitte neu anmelden.'); return; }
    err.textContent = ex instanceof Error ? ex.message : 'Löschen fehlgeschlagen.';
    err.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Erneut versuchen';
  }
}

function toast(text: string) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

function renderAgenda() {
  const t = today();
  const nowMin = minutesIn(new Date(), tz);
  const { title, days } = agendaList();
  const blocks = days
    .map((d) => {
      const list = entries.filter((e) => e.day === d).sort(byTime);
      if (!list.length && days.length > 1) return '';
      const k = kpis(list);
      const head = `<header class="day-head"><h3>${relDay(d)} <span>${fmtDay(d, { day: 'numeric', month: 'long' })}</span></h3>
        <p>${k.res ? `${k.res} Res.` : ''}${k.res && k.guests ? ` · ${k.guests} Gäste` : ''}${k.res && k.orders ? ' · ' : ''}${k.orders ? `${k.orders} Best. · ${eur.format(k.revenue)}` : ''}</p></header>`;
      if (!list.length) return `${head}<div class="empty">${icon.cal}<p>Für ${relDay(d) === 'Heute' || relDay(d) === 'Morgen' ? relDay(d).toLowerCase() : 'diesen Tag'} liegt noch nichts vor.</p></div>`;
      let rows = list.map((e) => entryRow(e, d === t ? nowMin : null));
      if (d === t) {
        const idx = list.findIndex((e) => (e.minutes ?? 0) >= nowMin);
        const marker = `<li class="now" aria-label="Jetzt"><span>Jetzt ${fmtTime(new Date())}</span></li>`;
        if (idx === -1) rows.push(marker); else rows.splice(idx, 0, marker);
      }
      return `${head}<ol class="entries">${rows.join('')}</ol>`;
    })
    .join('');
  const tabs = [['today', 'Heute'], ['tomorrow', 'Morgen'], ['week', '7 Tage'], ['all', 'Alles']]
    .map(([k, l]) => `<button role="tab" aria-selected="${ui.agenda === k}" data-agenda="${k}">${l}</button>`)
    .join('');
  return `<section class="card agenda" aria-labelledby="agenda-h">
    <div class="card-head">
      <div><p class="eyebrow">Kommende Termine</p><h2 id="agenda-h">${esc(title)}</h2></div>
      <div class="tabs" role="tablist" aria-label="Zeitraum">${tabs}</div>
    </div>
    ${renderStrip()}
    <div class="agenda-body">${blocks || `<div class="empty">${icon.cal}<p>Keine kommenden Reservierungen oder Bestellungen.</p></div>`}</div>
  </section>`;
}

/** 14-Tage-Leiste: Anzahl pro Tag, antippen = Tag anzeigen */
function renderStrip() {
  const t = today();
  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i));
  const max = Math.max(1, ...days.map((d) => entries.filter((e) => e.day === d).length));
  return `<div class="strip" role="list">${days
    .map((d) => {
      const list = entries.filter((e) => e.day === d);
      const res = list.filter((e) => e.kind === 'res').length;
      const ord = list.length - res;
      const sel = ui.agenda === d || (ui.agenda === 'today' && d === t) || (ui.agenda === 'tomorrow' && d === addDays(t, 1));
      return `<button role="listitem" class="sday${sel ? ' sel' : ''}${d === t ? ' is-today' : ''}" data-day="${d}" aria-label="${fmtDay(d)}: ${res} Reservierungen, ${ord} Bestellungen">
        <span class="sd-wd">${fmtDay(d, { weekday: 'short' }).replace('.', '')}</span>
        <span class="sd-num">${+d.slice(8)}</span>
        <span class="sd-bars"><i class="res" style="height:${(res / max) * 100}%"></i><i class="order" style="height:${(ord / max) * 100}%"></i></span>
        <span class="sd-count">${list.length || '·'}</span>
      </button>`;
    })
    .join('')}</div>`;
}

function delta(cur: number | null, prev: number | null, goodUp = true) {
  if (cur == null || prev == null || ui.range === 'all') return '';
  if (prev === 0) return cur ? '<span class="delta flat">neu</span>' : '';
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return '<span class="delta flat">± 0 %</span>';
  const up = pct > 0;
  return `<span class="delta ${up === goodUp ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${Math.abs(pct)} %</span>`;
}

function tile(label: string, value: string, ic: string, extra = '', spark = '') {
  return `<div class="tile"><div class="tile-top"><span class="tile-icon">${ic}</span><span class="tile-label">${label}</span></div>
    <div class="tile-value">${value}</div><div class="tile-foot">${extra}${spark}</div></div>`;
}

function renderToday() {
  const t = today();
  const tm = addDays(t, 1);
  const kt = kpis(entries.filter((e) => e.day === t));
  const km = kpis(entries.filter((e) => e.day === tm));
  const week = kpis(entries.filter((e) => e.day && e.day >= t && e.day <= addDays(t, 6)));
  const sub = (k: Kpis) => `${k.res} Res. · ${k.orders} Best.`;
  return `<section class="hero" aria-label="Überblick">
    <div class="hero-text">
      <p class="eyebrow">${fmtDay(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h1 class="display">${greeting()}</h1>
      <p class="muted">${kt.res + kt.orders
        ? `Heute ${kt.res === 1 ? 'ist <b>1 Tisch</b>' : `sind <b>${kt.res} Tische</b>`} reserviert${kt.guests ? ` für <b>${kt.guests} Gäste</b>` : ''} und <b>${kt.orders}</b> ${kt.orders === 1 ? 'Bestellung' : 'Bestellungen'} angefragt.`
        : 'Für heute liegt noch keine Anfrage vor.'}</p>
    </div>
    <div class="tiles four">
      ${tile('Reservierungen heute', String(kt.res), icon.table, kt.guests ? `<span class="tile-sub">${kt.guests} Gäste</span>` : '<span class="tile-sub">Tische</span>')}
      ${tile('Bestellungen heute', String(kt.orders), icon.bag, `<span class="tile-sub">${eur.format(kt.revenue)}</span>`)}
      ${tile('Morgen', String(km.res + km.orders), icon.cal, `<span class="tile-sub">${sub(km)}</span>`)}
      ${tile('Nächste 7 Tage', String(week.res + week.orders), icon.clock, `<span class="tile-sub">${sub(week)}${week.guests ? ` · ${week.guests} Gäste` : ''}</span>`)}
    </div>
  </section>`;
}

function greeting() {
  const h = Math.floor(minutesIn(new Date(), tz) / 60);
  return h < 11 ? 'Guten Morgen' : h < 17 ? 'Buongiorno' : 'Buonasera';
}

function renderStats(width: number) {
  const t = today();
  const p = periodOf(ui.range, t, entries);
  const pp = previous(p);
  const cur = entries.filter((e) => inPeriod(e, p));
  const prev = entries.filter((e) => inPeriod(e, pp));
  const k = kpis(cur);
  const kp = kpis(prev);
  const days = perDay(cur, p);
  const sparkDays = days.slice(-Math.min(days.length, 30));
  const ranges: [number | 'all', string][] = [[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage'], ['all', 'Alles']];

  const colW = Math.max(280, width);
  const daily = stackedColumns(
    days.map((d) => ({
      label: days.length > 45 ? fmtDay(d.key, { day: 'numeric', month: 'short' }) : fmtDay(d.key, { day: 'numeric', month: 'numeric' }),
      tip: fmtDay(d.key, { weekday: 'short', day: 'numeric', month: 'long' }),
      res: d.res,
      order: d.order,
    })),
    colW,
  );
  const wd = perWeekday(cur);
  const halfW = width > 900 ? Math.floor((width - 24) / 2) - 48 : width - 40;
  const weekdays = stackedColumns(wd.map((w, i) => ({ label: WD[i], tip: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][i], res: w.res, order: w.order })), Math.max(260, halfW), { height: 200, labelEvery: 1 });
  const dishes = topDishes(cur.filter((e) => e.kind === 'order'));
  const langs = countBy(cur, (e) => e.lang || '');
  const modes = countBy(cur.filter((e) => e.kind === 'order'), (e) => e.mode || '');
  const modeName: Record<string, string> = { pickup: 'Abholung', dinein: 'Vor Ort', '': 'Unbekannt (ältere Einträge)' };

  const legend = '<ul class="legend"><li><i class="k res"></i>Reservierungen</li><li><i class="k order"></i>Bestellungen</li></ul>';

  return `<section class="stats" aria-labelledby="stats-h">
    <div class="section-head">
      <div><p class="eyebrow">Auswertung nach Eingang</p><h2 id="stats-h" class="display">Statistiken</h2></div>
      <div class="tabs" role="tablist" aria-label="Auswertungszeitraum">${ranges
        .map(([r, l]) => `<button role="tab" aria-selected="${ui.range === r}" data-range="${r}">${l}</button>`)
        .join('')}</div>
    </div>
    <p class="period muted">${fmtDay(p.from, { day: 'numeric', month: 'long', year: 'numeric' })} – ${fmtDay(p.to, { day: 'numeric', month: 'long', year: 'numeric' })}${ui.range !== 'all' ? ' · Veränderung zum Zeitraum davor' : ''}</p>

    <div class="tiles five">
      ${tile('Reservierungen', String(k.res), icon.table, delta(k.res, kp.res), sparkline(sparkDays.map((d) => d.res)))}
      ${tile('Gäste (reserviert)', k.guestsKnown ? String(k.guests) : '–', icon.people, k.guestsKnown ? delta(k.guests, kp.guestsKnown ? kp.guests : null) : '<span class="tile-sub">ab jetzt erfasst</span>')}
      ${tile('Bestellungen', String(k.orders), icon.bag, delta(k.orders, kp.orders), sparkline(sparkDays.map((d) => d.order)))}
      ${tile('Bestellwert', eur0.format(k.revenue), icon.euro, k.avgOrder != null ? `<span class="tile-sub">Ø ${eur.format(k.avgOrder)}</span>${delta(k.revenue, kp.revenue)}` : '')}
      ${tile('Ø Vorlauf', k.leadDays != null ? `${num1.format(k.leadDays)} <small>Tage</small>` : '–', icon.clock, '<span class="tile-sub">Reservierung im Voraus</span>')}
    </div>

    <div class="grid">
      <article class="card span-2">
        <div class="card-head"><div><h3>Anfragen pro Tag</h3><p class="muted small">Wann Reservierungen und Bestellungen eingegangen sind</p></div>${legend}</div>
        <div class="chart-wrap" data-chart="daily">${daily}</div>
      </article>

      <article class="card">
        <div class="card-head"><div><h3>Beliebteste Gerichte</h3><p class="muted small">${dishes.total} bestellte Portionen</p></div></div>
        ${dishes.rows.length ? hbars(dishes.rows.map((r) => ({ name: r.name, value: r.qty, note: `${Math.round((r.qty / dishes.total) * 100)} % aller Portionen` })), 'order') : '<p class="empty small">Noch keine Bestellungen im Zeitraum.</p>'}
      </article>

      <article class="card">
        <div class="card-head"><div><h3>Stoßzeiten</h3><p class="muted small">Gewünschte Uhrzeit nach Wochentag</p></div></div>
        ${heatmap(heat(cur), WD, HOURS.map(String))}
        <div class="heat-scale" aria-hidden="true"><span>wenig</span><i></i><span>viel</span></div>
      </article>

      <article class="card">
        <div class="card-head"><div><h3>Beliebte Wochentage</h3><p class="muted small">Für welchen Tag angefragt wird</p></div>${legend}</div>
        <div class="chart-wrap">${weekdays}</div>
      </article>

      <article class="card">
        <div class="card-head"><div><h3>Gäste & Art</h3><p class="muted small">Sprache der Website und Bestellart</p></div></div>
        <h4 class="mini">Sprache</h4>
        ${segmented(langs.slice(0, 5).map(([l, v], i) => ({ label: LANG_NAMES[l] || l.toUpperCase(), value: v, color: l ? LANG_COLORS[i] : 'var(--neutral)' })).concat(langs.length > 5 ? [{ label: 'Andere', value: langs.slice(5).reduce((s, x) => s + x[1], 0), color: 'var(--neutral)' }] : []))}
        <h4 class="mini">Bestellungen</h4>
        ${modes.length ? segmented(modes.map(([m, v]) => ({ label: modeName[m] || m, value: v, color: m === 'pickup' ? 'var(--order)' : m === 'dinein' ? 'var(--res)' : 'var(--neutral)' }))) : '<p class="empty small">Keine Bestellungen im Zeitraum.</p>'}
      </article>
    </div>
  </section>`;
}

function renderTable() {
  const q = ui.query.trim().toLowerCase();
  const list = [...entries]
    .sort((a, b) => b.received.getTime() - a.received.getTime())
    .filter((e) => !q || [e.kind === 'res' ? 'reservierung' : 'bestellung', e.day ? fmtDay(e.day) : '', e.time, e.items.map((i) => i.name).join(' '), e.lang].join(' ').toLowerCase().includes(q));
  const rows = list.slice(0, ui.tableLimit).map((e) => `<tr>
      <td data-l="Eingang">${fmtStamp(e.received)}</td>
      <td data-l="Typ"><span class="badge ${e.kind}">${e.kind === 'res' ? 'Reservierung' : e.mode === 'dinein' ? 'Vor Ort' : e.mode === 'pickup' ? 'Abholung' : 'Bestellung'}</span></td>
      <td data-l="Termin">${e.day ? fmtDay(e.day, { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' }) : '–'} ${e.time}</td>
      <td data-l="Personen" class="num${e.persons ? '' : ' na'}">${e.persons ?? '–'}</td>
      <td data-l="Gerichte" class="dishes${e.items.length ? '' : ' na'}">${e.items.map((i) => `${i.qty}× ${esc(i.name)}`).join(', ') || '–'}</td>
      <td data-l="Summe" class="num${e.total != null ? '' : ' na'}">${e.total != null ? eur.format(e.total) : '–'}</td>
      <td data-l="Sprache">${(e.lang || '–').toUpperCase()}</td>
      <td class="act">${delBtn(e)}</td>
    </tr>`).join('');
  return `<section class="card table-card" aria-labelledby="table-h">
    <div class="card-head">
      <div><p class="eyebrow">Alle Einträge</p><h2 id="table-h">Verlauf</h2></div>
      <label class="search">${icon.search}<input type="search" id="q" placeholder="Suchen: Gericht, Datum, Typ …" value="${esc(ui.query)}" aria-label="Einträge durchsuchen" /></label>
    </div>
    <div class="table-scroll"><table>
      <thead><tr><th>Eingang</th><th>Typ</th><th>Termin</th><th class="num">Pers.</th><th>Gerichte</th><th class="num">Summe</th><th>Sprache</th><th><span class="sr">Aktion</span></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" class="empty">Nichts gefunden.</td></tr>'}</tbody>
    </table></div>
    ${list.length > ui.tableLimit ? `<button class="btn ghost more" data-more>Weitere ${Math.min(40, list.length - ui.tableLimit)} von ${list.length - ui.tableLimit} anzeigen</button>` : `<p class="muted small center">${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'}</p>`}
  </section>`;
}

function render() {
  const scrollY = window.scrollY;
  const focusId = document.activeElement?.id;
  app.innerHTML = `
  <header class="topbar">
    <div class="topbar-in">
      <a class="brand" href="./${demo ? '?demo' : ''}"><span class="brand-mark">V</span><span><b>${esc(cfg.restaurant)}</b><small>Dashboard</small></span></a>
      <div class="top-actions">
        <span class="live${loadError ? ' warn' : ''}" title="${loadError ? esc(loadError) : 'Aktualisiert sich automatisch'}"><i></i>${demo ? 'Demo-Daten' : lastLoad ? `Stand ${fmtTime(lastLoad)}` : ''}</span>
        <button class="icon-btn refresh" data-refresh aria-label="Jetzt aktualisieren" title="Jetzt aktualisieren">${icon.refresh}</button>
        <button class="icon-btn" data-theme aria-label="${isDark() ? 'Helles' : 'Dunkles'} Design" title="${isDark() ? 'Helles' : 'Dunkles'} Design">${isDark() ? icon.sun : icon.moon}</button>
        ${demo ? '<a class="btn small ghost" href="./">Anmelden</a>' : `<button class="icon-btn" data-logout aria-label="Abmelden" title="Abmelden">${icon.out}</button>`}
      </div>
    </div>
  </header>
  <main class="wrap">
    ${loadError ? `<p class="banner" role="status">${esc(loadError)}</p>` : ''}
    ${demo ? '<p class="banner demo" role="status">Vorschau mit erfundenen Beispieldaten.</p>' : ''}
    ${renderToday()}
    ${renderAgenda()}
    ${renderStats(Math.min(1180, document.documentElement.clientWidth - 32) - 48)}
    ${renderTable()}
    <footer class="foot muted small">
      <p>Anonyme Daten aus dem Google Sheet: ohne Namen, Telefonnummern oder Notizen. Reservierungen und Bestellungen sind <b>Anfragen</b> per WhatsApp, bestätigt wird im Chat.</p>
    </footer>
  </main>`;
  window.scrollTo(0, scrollY);
  if (focusId === 'q') {
    const q = document.getElementById('q') as HTMLInputElement;
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
}

/* ------------------------------------------------------------- Ereignisse */
app.addEventListener('click', (e) => {
  const t = (e.target as Element).closest<HTMLElement>('button, a');
  if (!t) return;
  if (t.dataset.del) { const en = entries.find((x) => x.id === Number(t.dataset.del)); if (en) askDelete(en); }
  else if (t.dataset.agenda) { ui.agenda = t.dataset.agenda; render(); }
  else if (t.dataset.day) { const d = t.dataset.day; const td = today(); ui.agenda = d === td ? 'today' : d === addDays(td, 1) ? 'tomorrow' : d; render(); }
  else if (t.dataset.range) { ui.range = t.dataset.range === 'all' ? 'all' : Number(t.dataset.range); render(); }
  else if ('refresh' in t.dataset) reload();
  else if ('theme' in t.dataset) toggleTheme();
  else if ('more' in t.dataset) { ui.tableLimit += 40; render(); }
  else if ('logout' in t.dataset) { clearSession(); session = null; entries = []; renderLogin(); }
});
app.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'q') { ui.query = t.value; ui.tableLimit = 40; render(); }
});
let resizeT = 0;
let lastW = document.documentElement.clientWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = window.setTimeout(() => {
    const w = document.documentElement.clientWidth;
    if (Math.abs(w - lastW) > 20 && entries.length + 1 && app.querySelector('.topbar')) { lastW = w; render(); }
  }, 150);
});
// Zurück in den Tab → sofort frische Daten
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && lastLoad && Date.now() - lastLoad.getTime() > 60_000 && app.querySelector('.topbar')) reload();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (app.querySelector('.topbar')) render(); });

/* ------------------------------------------------------------------ Start */
(async function boot() {
  cfg = await loadConfig();
  tz = cfg.timezone;
  installTooltip();
  if (demo) { ingest(demoRows(cfg.timezone)); start(); return; }
  session = readSession();
  if (session && cfg.apiUrl && session.apiUrl !== cfg.apiUrl) session = { ...session, apiUrl: cfg.apiUrl };
  if (!session) { renderLogin(); return; }
  app.innerHTML = '<div class="loading"><span class="brand-mark big">V</span><p>Daten werden geladen …</p></div>';
  try {
    const data = await fetchRows(session);
    ingest(data.rows, data.timezone);
    start();
  } catch (err) {
    if (err instanceof KeyError) { clearSession(); session = null; }
    renderLogin(err instanceof KeyError ? 'Bitte neu anmelden.' : err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.');
  }
})();
