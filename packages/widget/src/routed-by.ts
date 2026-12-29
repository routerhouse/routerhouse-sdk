// The link back: the official RouterHouse mark and "Routed by RouterHouse", to routerhouse.xyz in a new tab. The mark is the
// kit file mark-roofline-on-dark.svg, byte-identical, as a data URL (test/routed-by.test.mjs compares the bytes), on its own
// dark ground, so it reads on any theme a site sets. The address is plain: no id, no referrer, nothing is measured.
export const ROOFLINE_MARK = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" ><g fill="none" stroke="%23FEF4E3" stroke-linecap="round" stroke-linejoin="round"><path d="M10 29 32 11l22 18" stroke-width="6"/><path d="M15 52l17-21 17 21M32 52V31" stroke-width="4"/></g><circle cx="15" cy="52" r="5" fill="%23FEF4E3"/><circle cx="32" cy="52" r="5" fill="%23FEF4E3"/><circle cx="49" cy="52" r="5" fill="%23FEF4E3"/><circle cx="32" cy="31" r="6.5" fill="%23FD7716"/></svg>%0A';
export const ROUTERHOUSE_HOME = 'https://routerhouse.xyz/';
export function routedBy(): HTMLAnchorElement {
  const a = document.createElement('a'); a.className = 'rhby'; a.href = ROUTERHOUSE_HOME; a.target = '_blank'; a.rel = 'nofollow noopener noreferrer';
  const m = document.createElement('img'); m.src = ROOFLINE_MARK; m.alt = ''; m.width = 20; m.height = 20;
  const t = document.createElement('span'); t.textContent = 'Routed by RouterHouse';
  a.append(m, t); return a;
}
