// "Route tape": a token's price chart where every trade is a dot at the price it filled, coloured by the venue it filled at
// (the venue's own mark in the legend), sized by its US dollar value (filled = buy, ring = sell); under it the dollars per slot,
// by venue. The same design as app.routerhouse.xyz/token/<chain>/<address>/. Data: the RouterHouse API's launchpad reads
// (/v1/launchpad/tokens/<chain>/<address>/trades), new trades every 15 s. No dependency; SVG only.
//   const tape = routeTape(el, { api, chain, address, onTrade })   tape.stop()
const NS = 'http://www.w3.org/2000/svg';
const sv = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const MARK = (v) => (/uniswap/i.test(v) ? 'uniswap.svg' : /pancake/i.test(v) ? 'pancakeswap.svg' : /aerodrome/i.test(v) ? 'aerodrome.png' : /deep/i.test(v) ? 'deep.png' : /raydium/i.test(v) ? 'raydium.png' : /meteora/i.test(v) ? 'meteora.svg' : null);
export const usd = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '–' : Number(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : Number(v) >= 1e3 ? `$${(v / 1e3).toFixed(2)}K` : `$${Number(v).toFixed(2)}`);
export const price = (p, sig = 4) => (!(Number(p) > 0) ? '–' : p >= 1 ? `$${Number(p).toFixed(2)}` : `$${Number(p).toFixed(Math.min(Math.floor(-Math.log10(p)) + sig, 14))}`);
const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function routeTape(el, { api = 'https://api.routerhouse.xyz', chain, address, marks = new URL('./marks/', import.meta.url).href, onState = () => {} }) {
  const div = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
  const plot = div('tape-plot'); const strip = div('tape-strip'); const legend = div('tape-legend'); const tip = div('tape-tip');
  legend.setAttribute('role', 'group'); legend.setAttribute('aria-label', 'Show venues'); tip.hidden = true;
  el.classList.add('tape'); el.replaceChildren(plot, strip, legend, tip);
  const st = { trades: [], hidden: new Set(), fresh: new Set(), timer: 0, stopped: false };
  const key = `${chain}/${address}`;
  async function read() {
    try {
      const r = await fetch(`${api}/v1/launchpad/tokens/${key}/trades?limit=100`, { headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json(); const have = new Set(st.trades.map((t) => t.id));
      for (const t of j.trades || []) if (t.priceUsd > 0 && !have.has(t.id)) { st.trades.push(t); if (st.trades.length > (j.trades || []).length) st.fresh.add(t.id); }
      st.trades.sort((a, b) => a.time - b.time); st.trades = st.trades.slice(-400);
      onState({ live: true, at: Date.now(), count: st.trades.length }); draw();
    } catch (e) { onState({ live: false, error: e.message }); if (!st.trades.length) draw(); }
    if (!st.stopped) st.timer = setTimeout(read, 15000);
  }
  function draw() {
    const w = plot.clientWidth; const h = plot.clientHeight; const sw = strip.clientWidth; const sh = strip.clientHeight;
    const rows = st.trades.filter((t) => !st.hidden.has(t.venue));
    const cols = ['--rh-s2', '--rh-s1', '--rh-s3', '--rh-s4', '--rh-s5'].map((n) => css(n) || '#6F8DDF');
    const by = new Map(); for (const t of st.trades) by.set(t.venue, (by.get(t.venue) || 0) + (t.usd || 0));
    const venues = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([name, u], i) => ({ name, u, color: cols[i % cols.length] }));
    if (!rows.length) { const p = document.createElement('p'); p.className = 'tape-empty'; p.textContent = st.trades.length ? 'Every venue is switched off below.' : 'No trade of this token is read yet.'; plot.replaceChildren(p); strip.replaceChildren(); paintLegend(venues); return; }
    const t0 = rows[0].time; const t1 = Math.max(rows[rows.length - 1].time, t0 + 60e3);
    let lo = Math.min(...rows.map((t) => t.priceUsd)); let hi = Math.max(...rows.map((t) => t.priceUsd)); if (hi === lo) { hi *= 1.01; lo *= 0.99; }
    const m = (hi - lo) * 0.12; lo = Math.max(0, lo - m); hi += m;
    const pad = { l: 4, r: w < 600 ? 80 : 96, t: 10, b: 18 };
    const x = (t) => pad.l + (t - t0) / (t1 - t0) * (w - pad.l - pad.r); const y = (p) => pad.t + (1 - (p - lo) / (hi - lo)) * (h - pad.t - pad.b);
    const svg = sv('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': 'Price in US dollars, every trade by venue' });
    for (let i = 0; i <= 3; i++) { const p = lo + (hi - lo) * i / 3; const yy = Math.round(y(p)) + 0.5; svg.append(sv('line', { x1: pad.l, x2: w - pad.r, y1: yy, y2: yy, class: 'tape-grid' })); const t = sv('text', { x: w - pad.r + 6, y: yy + 4, class: 'tape-ax' }); t.textContent = price(p, 3); svg.append(t); }
    for (const [i, t] of [[0, t0], [1, t1]]) { const tx = sv('text', { x: x(t), y: h - 3, class: 'tape-ax', 'text-anchor': i ? 'end' : 'start' }); tx.textContent = hm(t); svg.append(tx); }
    let d = ''; rows.forEach((t, i) => { d += i ? `H${x(t.time).toFixed(1)}V${y(t.priceUsd).toFixed(1)}` : `M${x(t.time).toFixed(1)} ${y(t.priceUsd).toFixed(1)}`; });
    svg.append(sv('path', { d, fill: 'none', stroke: css('--rh-line-2') || '#48422F', 'stroke-width': 1.5 }));
    const max = Math.max(...rows.map((t) => t.usd || 0), 1);
    for (const t of rows) {
      const v = venues.find((vv) => vv.name === t.venue); const r = 2.5 + Math.sqrt((t.usd || 0) / max) * (w < 600 ? 8 : 12);
      const c = sv('circle', { cx: x(t.time), cy: y(t.priceUsd), r, fill: t.side === 'buy' ? v.color : (css('--rh-surface') || '#181611'), 'fill-opacity': t.side === 'buy' ? 0.8 : 1, stroke: v.color, 'stroke-width': t.side === 'buy' ? 0 : 1.75 });
      if (st.fresh.has(t.id)) c.classList.add('tape-in'); c.__t = t; svg.append(c);
    }
    st.fresh.clear(); plot.replaceChildren(svg);
    const ss = sv('svg', { viewBox: `0 0 ${sw} ${sh}`, width: sw, height: sh, 'aria-hidden': 'true' }); const n = sw < 600 ? 24 : 40; const bw = (sw - pad.l - pad.r) / n;
    const B = Array.from({ length: n }, () => new Map()); for (const t of rows) { const i = Math.min(n - 1, Math.floor((t.time - t0) / (t1 - t0) * n)); B[i].set(t.venue, (B[i].get(t.venue) || 0) + (t.usd || 0)); }
    const mx = Math.max(...B.map((b) => [...b.values()].reduce((a, u) => a + u, 0)), 1);
    B.forEach((b, i) => { let yy = sh - 2; for (const v of venues) { const u = b.get(v.name); if (!u) continue; const hh = Math.max(1, u / mx * (sh - 6)); yy -= hh; ss.append(sv('rect', { x: pad.l + i * bw + 1, y: yy, width: Math.max(1, bw - 2), height: hh, fill: v.color, rx: 1 })); } });
    strip.replaceChildren(ss); paintLegend(venues);
  }
  function paintLegend(venues) {
    legend.replaceChildren(); const tot = venues.reduce((a, v) => a + v.u, 0) || 1;
    for (const v of venues) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tape-lg'; b.setAttribute('aria-pressed', String(!st.hidden.has(v.name)));
      const f = MARK(v.name); const sw = document.createElement('span'); sw.className = 'tape-sw'; sw.style.background = v.color; b.append(sw);
      if (f) { const im = document.createElement('img'); im.src = `${marks}venues/${f}`; im.width = 16; im.height = 16; im.alt = ''; b.append(im); }
      const nm = document.createElement('span'); nm.textContent = v.name; const pc = document.createElement('b'); pc.textContent = `${Math.round(v.u / tot * 100)}%`; b.append(nm, pc);
      b.addEventListener('click', () => { if (st.hidden.has(v.name)) st.hidden.delete(v.name); else st.hidden.add(v.name); draw(); });
      legend.append(b);
    }
  }
  plot.addEventListener('pointermove', (e) => {
    const t = e.target.__t; if (!t) { tip.hidden = true; return; }
    tip.textContent = `${t.side === 'buy' ? 'Buy' : 'Sell'} ${usd(t.usd)} at ${price(t.priceUsd)} · ${t.venue} · ${hm(t.time)}`; tip.hidden = false;
    const r = el.getBoundingClientRect(); tip.style.left = `${Math.min(e.clientX - r.left + 10, r.width - 220)}px`; tip.style.top = `${e.clientY - r.top + 12}px`;
  });
  plot.addEventListener('pointerleave', () => { tip.hidden = true; });
  new ResizeObserver(draw).observe(plot);
  read();
  return { stop() { st.stopped = true; clearTimeout(st.timer); }, draw };
}
