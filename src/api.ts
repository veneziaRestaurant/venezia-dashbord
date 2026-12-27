import type { RawRow } from './parse';

export interface Config {
  restaurant: string;
  timezone: string;
  apiUrl: string;
  refreshMinutes: number;
}

export interface Session { apiUrl: string; key: string }

const STORE = 'venezia-dashboard-session';

export async function loadConfig(): Promise<Config> {
  const fallback: Config = { restaurant: 'Venezia', timezone: 'Europe/Vienna', apiUrl: '', refreshMinutes: 2 };
  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    return { ...fallback, ...(await res.json()) };
  } catch {
    return fallback;
  }
}

export function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    return s && s.apiUrl && s.key ? s : null;
  } catch {
    return null;
  }
}
export function saveSession(s: Session) {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* privates Fenster: dann nur für diese Sitzung */ }
}
export function clearSession() {
  try { localStorage.removeItem(STORE); } catch { /* egal */ }
}

export class KeyError extends Error {}

/** Löscht eine Zeile im Sheet. Das Skript prüft zusätzlich den Eingangszeitpunkt. */
export async function deleteRow(s: Session, row: number, received: string): Promise<void> {
  const res = await fetch(s.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'delete', key: s.key, row, received }),
    redirect: 'follow',
  });
  let data: { ok?: boolean; error?: string } = {};
  try { data = JSON.parse(await res.text()); } catch { throw new Error('Das Apps Script ist noch die alte Version (ohne Löschen).'); }
  if (data.ok) return;
  if (data.error === 'key') throw new KeyError('Schlüssel ungültig');
  if (data.error === 'moved' || data.error === 'gone') throw new Error('Die Tabelle hat sich inzwischen verändert. Bitte aktualisieren und erneut versuchen.');
  throw new Error(data.error || 'Löschen fehlgeschlagen.');
}

/**
 * Holt alle Zeilen aus der Apps-Script-WebApp.
 * POST mit text/plain: kein CORS-Preflight, und der Schlüssel steht nicht in der Adresse.
 */
export async function fetchRows(s: Session): Promise<{ rows: RawRow[]; timezone?: string }> {
  const res = await fetch(s.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'dashboard', key: s.key }),
    redirect: 'follow',
  });
  const text = await res.text();
  let data: { ok?: boolean; error?: string; rows?: RawRow[]; timezone?: string };
  try {
    data = JSON.parse(text);
  } catch {
    // Antwort „ok“ = altes Skript ohne Dashboard-Funktion
    throw new Error(text.trim() === 'ok'
      ? 'Das Apps Script ist noch die alte Version. Bitte den neuen Code einfügen und als neue Version bereitstellen.'
      : 'Unerwartete Antwort vom Apps Script.');
  }
  if (!data.ok) throw data.error === 'key' ? new KeyError('Schlüssel ungültig') : new Error(data.error || 'Fehler');
  return { rows: data.rows || [], timezone: data.timezone };
}
