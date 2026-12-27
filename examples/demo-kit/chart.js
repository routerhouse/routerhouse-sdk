// A small live line chart (SVG, no library): points are [unix ms, value, startsNewLine?] (series.js makes them).
// Hover or touch shows the value at a point. Fewer than MIN_POINTS points draw no line: two points joined by a straight
// line read as a steady rise that nobody measured (owner report 2026-12-27). The box says "Collecting prices" instead.
import { h, put } from './ui.js';
import { MIN_POINTS, segments } from './series.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
const clock = (t, day) => new Date(t).toLocaleString('en-GB', day ? { weekday: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' });

/**
 * mount(box, { label, format }) -> { set(points, note), count() }. The box keeps its size; nothing shifts.
 * note: said in place of the count while there is nothing to draw ("API not reachable").
 */
export function lineChart(box, { label = 'Price', format = (v) => String(v), min = MIN_POINTS } = {}) {
  box.classList.add('chartbox'); box.setAttribute('role', 'img');
  let pts = []; let note = null;
  const W = 1000, H = 400, PAD = 12;
  const draw = () => {
    put(box, ); box.onpointermove = null; box.onpointerleave = null;
    if (pts.length < min) {
      box.dataset.state = 'collecting'; box.setAttribute('aria-label', `${label}: ${note ?? `collecting prices, ${pts.length} of ${min}`}`);
      box.append(h('div', { class: 'cn' }, h('span', { class: 'cdots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('b', {}, note ? 'No chart yet' : 'Collecting prices'), h('span', { class: 'muted' }, note ?? `${pts.length} of ${min} points`)));
      return;
    }
    box.dataset.state = 'line';
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    // a nearly flat line sits in the middle of the box with a small band, not on the floor
    const minBand = Math.abs(hi) * 0.002 || 1;
    if (hi - lo < minBand) { const mid = (hi + lo) / 2; lo = mid - minBand / 2; hi = mid + minBand / 2; }
    const sp = hi - lo; const B = H;
    const X = (t) => ((t - x0) / (x1 - x0 || 1)) * W, Y = (v) => B - PAD - ((v - lo) / sp) * (B - 2 * PAD);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    for (const f of [0.25, 0.5, 0.75]) svg.append(el('line', { class: 'cg', x1: 0, x2: W, y1: B * f, y2: B * f }));
    for (const seg of segments(pts)) {
      const xy = seg.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`);
      if (seg.length === 1) { svg.append(el('path', { class: 'cl cd', d: `M${xy[0]} h0.01` })); continue; } // one point alone is a dot, never a line
      const d = xy.map((s, i) => `${i ? 'L' : 'M'}${s}`).join(' ');
      svg.append(el('path', { class: 'ca', d: `${d} L${X(seg[seg.length - 1][0]).toFixed(1)} ${B} L${X(seg[0][0]).toFixed(1)} ${B}Z` }), el('path', { class: 'cl', d }));
    }
    const cross = el('line', { class: 'cx', y1: 0, y2: B, x1: -10, x2: -10 }); svg.append(cross);
    const tip = h('div', { class: 'ct', hidden: true });
    const yl = [hi, lo].map((v, i) => h('span', { class: 'cy', style: `top:${((i ? B - PAD : PAD) / H) * 100}%` }, format(v)));
    const day = x1 - x0 > 20 * 3600e3;
    const xl = h('div', { class: 'cxl' }, h('span', {}, clock(x0, day)), h('span', {}, clock(x1, day)));
    box.append(h('div', { class: 'cplot' }, svg, ...yl), xl, tip); // the time labels have their own row under the plot
    box.setAttribute('aria-label', `${label}: ${format(pts[0][1])} at ${clock(x0, day)}, ${format(pts[pts.length - 1][1])} at ${clock(x1, day)}, between ${format(Math.min(...ys))} and ${format(Math.max(...ys))}`);
    const move = (clientX) => {
      const r = box.getBoundingClientRect(); const t = x0 + ((clientX - r.left) / r.width) * (x1 - x0);
      let best = pts[0]; for (const p of pts) if (Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
      const px = X(best[0]); cross.setAttribute('x1', px); cross.setAttribute('x2', px);
      tip.hidden = false; tip.textContent = `${format(best[1])} · ${new Date(best[0]).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
      const left = Math.min(Math.max((px / W) * r.width - tip.offsetWidth / 2, 0), r.width - tip.offsetWidth); tip.style.transform = `translate(${left}px, 4px)`;
    };
    box.onpointermove = (e) => move(e.clientX); box.onpointerleave = () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); };
  };
  draw();
  return {
    set(points, n = null) { pts = (points ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]); note = n; draw(); },
    count: () => pts.length,
  };
}
