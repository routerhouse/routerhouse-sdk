// Tiny DOM helpers shared by <routerhouse-token> and its lazy Pro chart. DOM calls and textContent only: no innerHTML with network data.
const SVGNS = 'http://www.w3.org/2000/svg';
export type Kid = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') { for (const d of String(v).split(';')) { const i = d.indexOf(':'); if (i > 0) e.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim()); } } // CSSOM property by property, not the style attribute: allowed under a strict CSP
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
export const icon = (path: string, size = 16): SVGSVGElement => {
  const s = document.createElementNS(SVGNS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', path); s.append(p); return s;
};
export const ICONS = { candle: 'M7 3v3M7 18v3M5 6h4v12H5zM17 2v4M17 14v4M15 6h4v8h-4z', out: 'M7 17 17 7M8 7h9v9', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', share: 'M4 12v7h16v-7M16 6l-4-4-4 4M12 2v14', ghost: 'M2 30 14 20 26 26 40 8 62 14', expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7', info: 'M12 16v-4M12 8h.01', close: 'M6 6l12 12M18 6 6 18', trend: 'M4 19 20 5', hline: 'M3 12h18M7 9v6M17 9v6', ray: 'M4 18 21 6', rect: 'M4 6h16v12H4z', fib: 'M3 5h18M3 10h18M3 15h12M3 20h18', measure: 'M3 17 17 3l4 4L7 21zM8 12l2 2M11 9l2 2', text: 'M5 6V4h14v2M12 4v16M9 20h6', magnet: 'M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4', undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a2 2 0 1 0 0-.01', ind: 'M4 20V10M10 20V4M16 20v-8M22 20H2', pointer: 'M5 3l14 8-6 2-2 6z', brush: 'M4 20c4 0 4-4 8-4l8-8-4-4-8 8c0 4-4 4-4 8z' };
/** A small "i" button that opens a short popover: the only place explanatory words live. */
let infoClose = false;
export function info(text: string | null | undefined): Node | null {
  if (!text) return null;
  const pop = h('span', { class: 'pop', role: 'tooltip' }, text); pop.hidden = true;
  const b = h('button', { class: 'inf', type: 'button', 'aria-label': 'About this figure', 'aria-expanded': 'false', 'data-feature': 'info-popovers' }, icon(ICONS.info, 12));
  const wrap = h('span', { class: 'infw' }, b, pop);
  b.addEventListener('click', (e) => { e.stopPropagation(); const open = pop.hidden; (wrap.getRootNode() as ShadowRoot).querySelectorAll('.pop').forEach((x) => { (x as HTMLElement).hidden = true; }); pop.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
  if (!infoClose) { infoClose = true; document.addEventListener('click', () => document.querySelectorAll('routerhouse-token').forEach((t) => t.shadowRoot?.querySelectorAll('.pop').forEach((x) => { (x as HTMLElement).hidden = true; }))); }
  return wrap;
}
