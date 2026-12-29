// Where demos-check cuts the header in two (a slow connection: the parts already painted must not move when the rest arrives).
// The places come from the header itself, by its structure, so a new menu needs no edit here. A header this cannot read is an error,
// never a check left out.
//   node tools/header-cuts.mjs     prints the places in the generated header; exit 1 when they cannot be read (seconds, no install)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** html of a page, or of the header alone -> [{ name, at }]: `at` counts characters from the start of the header */
export function headerCuts(html) {
  const from = html.indexOf('data-chrome="header"'), to = html.indexOf('</header>', from); if (from < 0 || to < 0) throw new Error('no header with data-chrome="header" in this page');
  const start = html.lastIndexOf('<', from), h = html.slice(start, to); const out = [];
  const tags = (s, base) => [...s.matchAll(/<(a|button)\b[^>]*>/g)].map((m) => ({ at: base + m.index, tag: m[0] }));
  const act = h.search(/<div\b[^>]*class="[^"]*\brh-top-act\b/), sheet = h.search(/<div\b[^>]*id="rh-sheet"/);
  if (act < 0 || sheet < act) throw new Error('no buttons (rh-top-act) before a menu (rh-sheet) in the header');
  const buttons = tags(h.slice(act, sheet), act), rows = tags(h.slice(sheet), sheet);
  if (buttons.length < 2 || rows.length < 3) throw new Error(`the header has ${buttons.length} buttons and ${rows.length} menu rows: too few to cut between`);
  out.push({ name: 'before the buttons', at: act });
  buttons.slice(1).forEach((b, i) => out.push({ name: `after button ${i + 1} of ${buttons.length}`, at: b.at }));
  out.push({ name: 'inside the second button\'s tag', at: buttons[1].at + Math.floor(buttons[1].tag.length / 2) });
  out.push({ name: 'before the menu', at: sheet }, { name: 'in the middle of the menu', at: rows[Math.floor(rows.length / 2)].at }, { name: 'before the last menu row', at: rows.at(-1).at });
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { const c = headerCuts(readFileSync(new URL('../examples/demo-kit/chrome/header.html', import.meta.url), 'utf8')); console.log(`header cuts: ${c.length} places (${c.map((x) => x.name).join(', ')})`); }
  catch (e) { console.error(`header cuts: ${e.message}`); process.exit(1); }
}
