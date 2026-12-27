/**
 * Kleine, abhängigkeitsfreie Diagramme (SVG/HTML).
 * Regeln: dünne Balken (max. 24 px) mit 4 px gerundetem Ende, 2 px Lücke zwischen
 * gestapelten Teilen, zurückhaltende Hilfslinien, Werte per Tooltip.
 * Farben kommen ausschließlich aus CSS-Variablen (--res, --order), damit Hell/Dunkel stimmt.
 */

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Runde Achsenschritte (1, 2, 5, 10, 20 …) und passendes Maximum */
function scale(v: number) {
  const raw = Math.max(1, v) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p);
  const max = Math.max(step, Math.ceil(v / step) * step);
  return { max, ticks: Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step) };
}

/** Pfad für einen Balken mit gerundeter Oberkante und eckiger Basis */
function barPath(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export interface StackCol { label: string; tip: string; res: number; order: number; muted?: boolean }

/** Gestapelte Säulen: Reservierungen unten, Bestellungen oben */
export function stackedColumns(cols: StackCol[], width: number, opts: { height?: number; labelEvery?: number } = {}) {
  const H = opts.height ?? 220;
  const padL = 30, padR = 6, padT = 10, padB = 26;
  const innerW = Math.max(60, width - padL - padR);
  const innerH = H - padT - padB;
  const { max, ticks } = scale(Math.max(1, ...cols.map((c) => c.res + c.order)));
  const band = innerW / cols.length;
  const bw = Math.max(3, Math.min(24, band * 0.62));
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const every = opts.labelEvery ?? Math.max(1, Math.ceil(cols.length / Math.max(1, Math.floor(innerW / 46))));
  let s = `<svg class="chart" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img">`;
  for (const t of ticks) {
    const ty = y(t);
    s += `<line class="grid" x1="${padL}" x2="${width - padR}" y1="${ty}" y2="${ty}"/>`;
    s += `<text class="axis" x="${padL - 8}" y="${ty + 4}" text-anchor="end">${Math.round(t)}</text>`;
  }
  cols.forEach((c, i) => {
    const cx = padL + band * i + band / 2;
    const x = cx - bw / 2;
    const total = c.res + c.order;
    const gap = c.res && c.order ? 2 : 0;
    const hRes = (c.res / max) * innerH;
    const hOrd = (c.order / max) * innerH;
    const base = padT + innerH;
    if (c.res) s += `<path class="m-res${c.muted ? ' muted' : ''}" d="${c.order ? `M${x},${base}V${base - hRes}H${x + bw}V${base}Z` : barPath(x, base - hRes, bw, hRes, 4)}"/>`;
    if (c.order) s += `<path class="m-order${c.muted ? ' muted' : ''}" d="${barPath(x, base - hRes - hOrd - gap, bw, Math.max(0, hOrd), 4)}"/>`;
    if (i % every === 0 || i === cols.length - 1 && cols.length <= 10) {
      s += `<text class="axis" x="${cx}" y="${H - 8}" text-anchor="middle">${esc(c.label)}</text>`;
    }
    s += `<rect class="hit" x="${padL + band * i}" y="${padT}" width="${band}" height="${innerH}" data-tip="${esc(
      `<b>${c.tip}</b><span><i class="k res"></i>Reservierungen <em>${c.res}</em></span><span><i class="k order"></i>Bestellungen <em>${c.order}</em></span><span class="sum">Gesamt <em>${total}</em></span>`
    )}"/>`;
  });
  s += `<line class="base" x1="${padL}" x2="${width - padR}" y1="${padT + innerH}" y2="${padT + innerH}"/>`;
  return s + '</svg>';
}

/** Mini-Verlauf für Kennzahl-Kacheln */
export function sparkline(values: number[], w = 120, h = 34) {
  if (values.length < 2) return '';
  const max = Math.max(1, ...values);
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 8)).toFixed(1)}`);
  const last = pts[pts.length - 1].split(',');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <path class="spark-area" d="M0,${h} L${pts.join(' L')} L${w},${h}Z"/>
    <polyline class="spark-line" points="${pts.join(' ')}"/>
    <circle class="spark-dot" cx="${last[0]}" cy="${last[1]}" r="3.5"/></svg>`;
}

/** Waagerechte Balken (HTML) – Rangliste */
export function hbars(rows: { name: string; value: number; note?: string }[], cls = 'res') {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<ol class="hbars">${rows
    .map((r, i) => `<li data-tip="${esc(`<b>${esc(r.name)}</b><span>${r.value}× bestellt${r.note ? ` · ${r.note}` : ''}</span>`)}">
      <span class="hb-rank">${i + 1}</span><span class="hb-name">${esc(r.name)}</span>
      <span class="hb-track"><span class="hb-fill ${cls}" style="width:${(r.value / max) * 100}%"></span></span>
      <span class="hb-val">${r.value}</span></li>`)
    .join('')}</ol>`;
}

/** Wärmekarte: Zeilen × Spalten, Intensität = Anzahl (eine Farbe, hell → dunkel) */
export function heatmap(grid: number[][], rowLabels: string[], colLabels: string[]) {
  const max = Math.max(1, ...grid.flat());
  let s = `<div class="heat" style="--cols:${colLabels.length}"><span></span>`;
  s += colLabels.map((c) => `<span class="heat-col">${c}</span>`).join('');
  grid.forEach((row, r) => {
    s += `<span class="heat-row">${rowLabels[r]}</span>`;
    s += row
      .map((v, c) => {
        const pct = v ? Math.round(14 + (v / max) * 86) : 0;
        return `<span class="cell${v ? '' : ' zero'}" style="--p:${pct}%" data-tip="${esc(
          `<b>${rowLabels[r]}, ${colLabels[c]}–${String(+colLabels[c] + 1)} Uhr</b><span>${v} ${v === 1 ? 'Termin' : 'Termine'}</span>`
        )}"></span>`;
      })
      .join('');
  });
  return s + '</div>';
}

/** Ein Ganzes, in Teile zerlegt – mit Legende darunter */
export function segmented(parts: { label: string; value: number; color: string }[]) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const bar = parts
    .filter((p) => p.value)
    .map((p) => `<span class="seg" style="flex:${p.value};background:${p.color}" data-tip="${esc(
      `<b>${esc(p.label)}</b><span>${p.value} · ${Math.round((p.value / total) * 100)} %</span>`
    )}"></span>`)
    .join('');
  const legend = parts
    .filter((p) => p.value)
    .map((p) => `<li><i style="background:${p.color}"></i>${esc(p.label)} <b>${Math.round((p.value / total) * 100)} %</b><small>${p.value}</small></li>`)
    .join('');
  return `<div class="segbar">${bar}</div><ul class="seglegend">${legend}</ul>`;
}

/** Ein Tooltip für alle Diagramme (folgt der Maus, auch per Fingertipp) */
export function installTooltip() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);
  let current: Element | null = null;
  const move = (e: PointerEvent) => {
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
    tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  };
  document.addEventListener('pointerover', (e) => {
    const t = (e.target as Element).closest?.('[data-tip]');
    if (t === current) return;
    current?.classList.remove('hover');
    current = t;
    if (!t) { tip.classList.remove('show'); return; }
    t.classList.add('hover');
    tip.innerHTML = t.getAttribute('data-tip')!;
    tip.classList.add('show');
    move(e);
  });
  document.addEventListener('pointermove', (e) => { if (current) move(e); });
  document.addEventListener('scroll', () => { current?.classList.remove('hover'); current = null; tip.classList.remove('show'); }, { passive: true });
}
