// Icons: Lucide (ISC licence, lucide.dev), the paths of the icons the demos use. 'c'/'r' parts are circles and rects.
// No DOM here: the build (tools/build-demos.mjs) draws the home page cards from the same table.
export const ICON_PATHS = {
  swap: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4', route: 'M6 17V9a4 4 0 0 1 4-4h6M18 7v8a4 4 0 0 1-4 4H8|c6,19,2|c18,5,2', wallet: 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-2',
  sun: 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4|c12,12,4', moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z', monitor: 'M8 21h8M12 17v4|r2,3,20,14,2', code: 'm16 18 6-6-6-6M8 6l-6 6 6 6', copy: 'M4 16V5a1 1 0 0 1 1-1h11|r8,8,13,13,2',
  check: 'm5 12 5 5L20 7', x: 'M18 6 6 18M6 6l12 12', shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10M9 12l2 2 4-4', alert: 'm21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3M12 9v4M12 17h.01',
  ext: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71', down: 'm6 9 6 6 6-6', send: 'm22 2-7 20-4-9-9-4zM22 2 11 13', bot: 'M12 8V4H8M2 14h2M20 14h2M15 13v2M9 13v2|r4,8,16,12,2',
  chart: 'M3 3v18h18M7 15l4-4 3 3 5-6', clock: 'M12 7v5l3 2|c12,12,9', layers: 'm12 2 9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5', refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  share: 'M8.6 13.5l6.8 4M15.4 6.5l-6.8 4|c18,5,3|c6,12,3|c18,19,3', info: 'M12 16v-4M12 8h.01|c12,12,9', terminal: 'm4 17 6-6-6-6M12 19h8', repeat: 'm17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
  chat: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z', hash: 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18', play: 'm7 4 13 8-13 8z', grid: 'r3,3,7,7,1|r14,3,7,7,1|r3,14,7,7,1|r14,14,7,7,1', search: 'm21 21-4.3-4.3|c11,11,7', plus: 'M12 5v14M5 12h14', trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6', flip: 'm3 16 4 4 4-4M7 20V4M21 8l-4-4-4 4M17 4v16', arrow: 'M5 12h14M13 6l6 6-6 6', pie: 'M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z', zap: 'M13 2 4 14h7l-1 8 9-12h-7z', lock: 'M7 11V7a5 5 0 0 1 10 0v4|r4,11,16,10,2', file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6', home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  tag: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z|c7.5,7.5,.5', activity: 'M22 12h-2.5a2 2 0 0 0-1.9 1.5l-2.4 8.3a.3.3 0 0 1-.5 0L9.2 2.2a.3.3 0 0 0-.5 0l-2.4 8.3A2 2 0 0 1 4.5 12H2',
};
/** One icon as an SVG string (the build's static HTML). */
export function iconSvg(name, size = 16) {
  const parts = (ICON_PATHS[name] ?? '').split('|').map((part) => {
    if (/^c[\d.,]+$/.test(part)) { const [cx, cy, r] = part.slice(1).split(','); return `<circle cx="${cx}" cy="${cy}" r="${r}"/>`; }
    if (/^r[\d.,]+$/.test(part)) { const [x, y, w, h, rx] = part.slice(1).split(','); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`; }
    return `<path d="${part}"/>`;
  }).join('');
  return `<svg viewBox="0 0 24 24" class="ic" width="${size}" height="${size}" aria-hidden="true">${parts}</svg>`;
}
