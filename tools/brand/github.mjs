// Makes the README art in brand/github/: animated hero banners (one per package, plus the repo and the organization),
// link buttons, the "How it works" diagram, the chains row and the features grid, each in a dark and a light file.
//
//   node tools/brand/github.mjs            (writes brand/github/*.svg)
//   node tools/brand/github.mjs --check    (exits 1 when a file differs; tools/github-art.test.mjs runs it)
//
// Everything is plain SVG that GitHub and npm show through <img>: no script, no external file. Text is drawn as paths
// from tools/brand/glyphs.json (outlines of Sora, Geist and Geist Mono, SIL Open Font License, made from the RouterHouse
// kit fonts) because an SVG shown as an image cannot load fonts. Motion is CSS inside the SVG and stops under
// prefers-reduced-motion. Marks are embedded as data: URLs holding the official files byte for byte:
//   brand/github/marks/kit     RouterHouse kit (Roofline mark, wordmark)
//   brand/github/marks/chains  chain marks used on routerhouse.xyz
//   brand/github/marks/social  X, Telegram, GitHub from the Gully sign-in icon kit (SOURCES.md there)
// Icons are Lucide (ISC), path data in tools/brand/icons.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { shownVersion, ORG_URL } from '../npm-state.mjs';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('brand/github/', ROOT);
const GLYPHS = JSON.parse(readFileSync(new URL('glyphs.json', import.meta.url), 'utf8'));
const ICONS = JSON.parse(readFileSync(new URL('icons.json', import.meta.url), 'utf8'));
const mark = (f) => readFileSync(new URL(`marks/${f}`, OUT));
const dataUrl = (f) => `data:${f.endsWith('.png') ? 'image/png' : 'image/svg+xml'};base64,${mark(f).toString('base64')}`;

export const THEMES = {
  dark: { bg: '#0F0E0B', surface: '#181611', surface2: '#211E17', line: '#332F25', line2: '#48422F', ink: '#FEF4E3', ink2: '#E6DAC3', muted: '#B5AA94', accent: '#FD7716', accentText: '#FF8A3D', onAccent: '#0F0E0B', up: '#5BC26A', grid: '#1C1A14' },
  light: { bg: '#FBF5E9', surface: '#FFFDF8', surface2: '#F4EAD6', line: '#E2D5BC', line2: '#CDBD9E', ink: '#0F0E0B', ink2: '#3B372D', muted: '#645C4E', accent: '#FD7716', accentText: '#A63F00', onAccent: '#0F0E0B', up: '#296D2D', grid: '#EFE4CF' },
};

// ---------- text as paths ----------
const r1 = (n) => Math.round(n * 10) / 10;
export function measure(font, size, s) {
  const f = GLYPHS[font];
  let w = 0;
  for (const ch of s) w += (f.g[ch] ?? f.g['?']).a;
  return (w * size) / 1000;
}
/** A <path> for a line of text. anchor: start | middle | end. y is the baseline. */
// glyphs used by the document being built; svg() writes each once in <defs> and the text refers to it with <use>
const used = new Map();
export function text(font, size, s, x, y, fill, anchor = 'start', extra = '') {
  const f = GLYPHS[font];
  const w = measure(font, size, s);
  let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const k = size / 1000;
  const parts = [];
  for (const ch of s) {
    const gl = f.g[ch] ?? f.g['?'];
    if (gl.d) {
      const id = `${font}-${ch.codePointAt(0).toString(36)}`;
      used.set(id, gl.d);
      parts.push(`<use href="#${id}" transform="translate(${r1(cx)} ${r1(y)}) scale(${k})"/>`);
    }
    cx += gl.a * k;
  }
  return `<g fill="${fill}"${extra}>${parts.join('')}</g>`;
}
/** Splits s into lines no wider than max. */
export function wrap(font, size, s, max) {
  const out = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(font, size, next) > max && cur) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
const icon = (name, x, y, size, color, sw = 2) => {
  const d = ICONS[name];
  if (!d) throw new Error(`no icon ${name} in icons.json`);
  return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
};
const img = (f, x, y, w, h) => `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${dataUrl(f)}"/>`;
const svg = (w, h, label, body, style = '') => {
  const defs = [...used].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('');
  used.clear();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">` +
    `<title>${label}</title>${style ? `<style>${style}</style>` : ''}<defs>${defs}</defs>${body}</svg>\n`;
};
const grid = (id, t, step = 32) =>
  `<defs><pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M${step} 0H0V${step}" fill="none" stroke="${t.grid}" stroke-width="1"/></pattern></defs>`;

// ---------- hero banner ----------
export const BANNERS = [
  { id: 'org', name: 'github.com/routerhouse', head: ['One swap API.', 'Every venue compared.'], line: 'Quotes, unsigned orders and webhooks on six chains. Your user signs in their own wallet.' },
  { id: 'repo', name: 'routerhouse-sdk', head: ['Build swaps', 'on one API.'], line: 'SDKs, CLI, widget and starters for the RouterHouse swap API.' },
  { id: 'sdk', name: '@routerhouse/sdk', head: ['TypeScript client', 'for RouterHouse.'], line: 'Quotes, unsigned orders, venues and status in the browser, Node, Bun, Deno and React Native.' },
  { id: 'react', name: '@routerhouse/react', head: ['React hooks for', 'quotes and orders.'], line: 'useQuote, useOrder and a provider on top of @routerhouse/sdk.' },
  { id: 'widget', name: '@routerhouse/widget', head: ['A swap box', 'for any page.'], line: 'One script tag or a React component. The visitor signs in their own wallet.' },
  { id: 'react-native', name: '@routerhouse/react-native', head: ['Swaps in your', 'React Native app.'], line: 'The SDK plus a native swap sheet.' },
  { id: 'cli', name: 'routerhouse', head: ['RouterHouse in', 'your terminal.'], line: 'Quotes, venues and unsigned orders. Commands routerhouse and rh, --json everywhere.' },
  { id: 'create-routerhouse', name: 'npm create routerhouse', head: ['Start a swap app', 'in one command.'], line: 'Node, web and bot starters wired to the RouterHouse swap API.' },
  { id: 'mcp', name: '@routerhouse/mcp', head: ['Quotes for', 'AI agents.'], line: 'An MCP server on your own computer: quotes and unsigned orders, never a key.' },
  { id: 'stealth', name: '@routerhouse/stealth', head: ['Stealth addresses.', 'Experimental.'], line: 'Switched off. Built for testing only, not open yet.' },
  { id: 'python', name: 'routerhouse (Python)', head: ['RouterHouse', 'for Python.'], line: 'A client generated from the OpenAPI spec. Standard library only.' },
  { id: 'go', name: 'routerhouse (Go)', head: ['RouterHouse', 'for Go.'], line: 'A client generated from the OpenAPI spec. Standard library only.' },
  { id: 'venues', name: 'routerhouse-venues', head: ['Every venue,', 'one file each.'], line: 'The venue registry RouterHouse routes from: one JSON file per DEX per chain, checked by tests.' },
];

export function banner(b, mode, narrow = false) {
  const t = THEMES[mode];
  // wide: text left, route right (1280x440). narrow (phones): stacked, larger type (720x780).
  const W = narrow ? 720 : 1280, H = narrow ? 780 : 440;
  const L = narrow ? 48 : 64; // left edge
  const k = narrow ? 1.25 : 1; // type scale for the narrow file
  const parts = [];
  parts.push(grid('g', t));
  parts.push(`<rect width="${W}" height="${H}" rx="24" fill="${t.bg}"/>`);
  parts.push(`<rect width="${W}" height="${H}" rx="24" fill="url(#g)" opacity=".9"/>`);
  parts.push(`<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="23.5" fill="none" stroke="${t.line}"/>`);
  // brand row: Roofline mark + wordmark (kit files, embedded as they are)
  const top = narrow ? 48 : 56;
  parts.push(img(`kit/mark-roofline-on-${mode}.svg`, L, top, 56, 56));
  parts.push(img(`kit/wordmark-on-${mode}.svg`, L + 72, top + 11, 264, 33));
  parts.push(text('geist500', 14 * k, 'by Gully Core', L + 348, top + 38, t.muted));
  // package chip
  const cy = narrow ? 134 : 146, fsChip = 15 * k, chipH = 34 * k;
  const chipW = measure('mono500', fsChip, b.name) + 40 * k;
  parts.push(`<rect x="${L}" y="${cy}" width="${r1(chipW)}" height="${r1(chipH)}" rx="${r1(chipH / 2)}" fill="${t.surface2}" stroke="${t.line2}"/>`);
  parts.push(`<circle cx="${r1(L + 17 * k)}" cy="${r1(cy + chipH / 2)}" r="${r1(4 * k)}" fill="${t.accent}" class="blink"/>`);
  parts.push(text('mono500', fsChip, b.name, L + 30 * k, cy + chipH / 2 + 5.2 * k, t.ink2));
  // headline + line
  // headline size: as large as fits the text column (never above 56 narrow / 46 wide)
  const hMax = narrow ? W - 2 * L : 600;
  const hs = Math.min(narrow ? 56 : 46, Math.floor((hMax / Math.max(...b.head.map((h) => measure('sora600', 1000, h)))) * 1000));
  const hy = narrow ? 252 : 250, hg = narrow ? 68 : 56;
  parts.push(text('sora600', hs, b.head[0], L, hy, t.ink));
  parts.push(text('sora600', hs, b.head[1], L, hy + hg, t.accentText));
  const ls = narrow ? 24 : 18, lw = narrow ? W - 2 * L : 520;
  const lines = wrap('geist400', ls, b.line, lw).slice(0, narrow ? 3 : 2);
  const ly = narrow ? hy + hg + 52 : 352;
  lines.forEach((s, i) => parts.push(text('geist400', ls, s, L, ly + i * ls * 1.45, t.muted)));

  // ----- route diagram (plan view) -----
  const P = narrow ? { x: L, y: 430, w: W - 2 * L, h: 316 } : { x: 700, y: 48, w: 516, h: 344 };
  parts.push(`<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="18" fill="${t.surface}" stroke="${t.line}"/>`);
  parts.push(`<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="18" fill="url(#g)" opacity=".7"/>`);
  parts.push(text('mono500', 12, 'QUOTE · 0.01 ETH TO USDC', P.x + 24, P.y + 34, t.muted));
  parts.push(text('mono500', 12, 'BASE', P.x + P.w - 24, P.y + 34, t.muted, 'end'));
  const inX = P.x + 60, inY = P.y + 172 + (narrow ? 0 : 16), outX = P.x + P.w - 66, outY = inY;
  const vx = r1(P.x + P.w * 0.49), vys = (narrow ? [64, 124, 184, 244] : [76, 138, 200, 262]).map((v) => P.y + v), chosen = 1;
  // paths
  vys.forEach((vy, i) => {
    const d = `M${inX + 22} ${inY} C ${inX + 90} ${inY} ${vx - 110} ${vy} ${vx - 58} ${vy} M ${vx + 58} ${vy} C ${vx + 110} ${vy} ${outX - 90} ${outY} ${outX - 30} ${outY}`;
    parts.push(`<path d="${d}" fill="none" stroke="${t.line2}" stroke-width="2" stroke-linecap="round"/>`);
    parts.push(`<path d="${d}" pathLength="100" fill="none" stroke="${t.ink2}" stroke-width="2.5" stroke-linecap="round" class="scan" style="animation-delay:${i * 0.12}s"/>`);
    if (i === chosen) parts.push(`<path d="${d}" pathLength="100" fill="none" stroke="${t.accent}" stroke-width="4" stroke-linecap="round" class="hot"/>`);
  });
  // venue boxes
  const names = ['venue A', 'venue B', 'venue C', 'venue D'];
  vys.forEach((vy, i) => {
    const hot = i === chosen;
    parts.push(`<rect x="${vx - 58}" y="${vy - 20}" width="116" height="40" rx="10" fill="${t.surface2}" stroke="${t.line2}"/>`);
    if (hot) parts.push(`<rect x="${vx - 58}" y="${vy - 20}" width="116" height="40" rx="10" fill="none" stroke="${t.accent}" stroke-width="2.5" class="pick"/>`);
    parts.push(text('mono500', 13, names[i], vx - 22, vy + 5, t.ink2, 'middle'));
    parts.push(`<g class="tick" style="animation-delay:${0.25 + i * 0.12}s">${icon('check', vx + 22, vy - 8, 16, hot ? t.accent : t.up, 2.5)}</g>`);
  });
  parts.push(text('mono500', 11, 'COMPARED, RANKED ON WHAT YOU RECEIVE AFTER FEES', P.x + P.w / 2, P.y + P.h - 20, t.muted, 'middle'));
  // input token node
  parts.push(`<circle cx="${inX}" cy="${inY}" r="22" fill="${t.surface2}" stroke="${t.line2}"/>`);
  parts.push(img('tokens/eth.svg', inX - 13, inY - 13, 26, 26));
  parts.push(text('mono500', 12, 'you sell', inX, inY + 44, t.muted, 'middle'));
  // output: wallet node
  parts.push(`<circle cx="${outX}" cy="${outY}" r="36" fill="${t.accent}" opacity=".18" class="glow"/>`);
  parts.push(`<circle cx="${outX}" cy="${outY}" r="26" fill="${t.surface2}" stroke="${t.line2}"/>`);
  parts.push(`<circle cx="${outX}" cy="${outY}" r="26" fill="none" stroke="${t.accent}" stroke-width="2.5" class="pick"/>`);
  parts.push(icon('wallet', outX - 12, outY - 12, 24, t.ink));
  parts.push(`<g class="sign">${text('mono500', 12, 'you sign', outX, outY + 48, t.accentText, 'middle')}</g>`);
  parts.push(`<g class="sign0">${text('mono500', 12, 'your wallet', outX, outY + 48, t.muted, 'middle')}</g>`);

  const T = 5.2;
  const style = [
    `.scan{stroke-dasharray:14 86;stroke-dashoffset:100;opacity:0;animation:scan ${T}s linear infinite}`,
    `.hot{stroke-dasharray:100;stroke-dashoffset:100;animation:hot ${T}s ease-in-out infinite}`,
    `.pick{opacity:0;animation:pick ${T}s ease-in-out infinite}`,
    `.tick{opacity:0;animation:tick ${T}s ease-out infinite}`,
    `.glow{opacity:0;animation:glow ${T}s ease-in-out infinite}`,
    `.sign{opacity:0;animation:pick ${T}s ease-in-out infinite}.sign0{animation:pick0 ${T}s ease-in-out infinite}`,
    `.blink{animation:blink 2.6s ease-in-out infinite}`,
    `@keyframes scan{0%{stroke-dashoffset:100;opacity:1}28%{stroke-dashoffset:0;opacity:1}32%,100%{stroke-dashoffset:0;opacity:0}}`,
    `@keyframes hot{0%,34%{stroke-dashoffset:100;opacity:1}56%{stroke-dashoffset:0;opacity:1}88%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}`,
    `@keyframes pick{0%,40%{opacity:0}52%,88%{opacity:1}100%{opacity:0}}`,
    `@keyframes pick0{0%,40%{opacity:1}52%,88%{opacity:0}100%{opacity:1}}`,
    `@keyframes tick{0%,12%{opacity:0}24%,88%{opacity:1}100%{opacity:0}}`,
    `@keyframes glow{0%,50%{opacity:0}62%{opacity:.35}76%{opacity:.12}88%{opacity:.3}100%{opacity:0}}`,
    `@keyframes blink{0%,100%{opacity:1}50%{opacity:.35}}`,
    // no motion: show the end state (route chosen, ticks, you sign)
    `@media (prefers-reduced-motion:reduce){.scan,.hot,.pick,.tick,.glow,.sign,.sign0,.blink{animation:none}.hot{stroke-dashoffset:0}.pick,.tick,.sign{opacity:1}.sign0{opacity:0}}`,
  ].join('');
  const label = `RouterHouse by Gully Core: ${b.name}. ${b.head.join(' ')} ${b.line}`;
  return svg(W, H, label.replace(/&/g, 'and'), parts.join(''), style);
}

// ---------- buttons ----------
const ghost = (t) => ({ fill: t.surface, stroke: t.line2, ink: t.ink });
export const BUTTONS = [
  { id: 'website', label: 'routerhouse.xyz', href: 'https://routerhouse.xyz', kind: 'primary', mark: (m) => `kit/mark-roofline-on-${m === 'dark' ? 'light' : 'dark'}.svg` },
  { id: 'app', label: 'Open app', href: 'https://app.routerhouse.xyz', icon: 'arrow-up-right' },
  { id: 'docs', label: 'Docs', href: 'https://docs.routerhouse.xyz/', icon: 'book-open' },
  { id: 'api', label: 'API reference', href: 'https://docs.routerhouse.xyz/api-reference/', icon: 'braces' },
  { id: 'status', label: 'Status', href: 'https://status.routerhouse.xyz', icon: 'activity' },
  { id: 'demos', label: 'Live demos', href: 'https://demo.routerhouse.xyz', icon: 'play' },
  { id: 'x', label: '@RouterHouse', href: 'https://x.com/RouterHouse', mark: (m) => `social/x-${m === 'dark' ? 'white' : 'black'}.png` },
  { id: 'telegram', label: 'Telegram channel', href: 'https://t.me/Router_House', mark: () => 'social/telegram.svg' },
  { id: 'bot', label: 'Telegram bot', href: 'https://t.me/routerhousebot', mark: () => 'social/telegram.svg' },
  // official links (owner 2026-12-12): Discord, Medium, Facebook. No Instagram: none exists.
  { id: 'discord', label: 'Discord', href: 'https://discord.gg/nN5ZBJpZVm', mark: () => 'social/discord.svg' },
  { id: 'medium', label: 'Medium', href: 'https://medium.com/@routerhouse', mark: (m) => `social/medium-${m === 'dark' ? 'white' : 'black'}.svg` },
  { id: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/routerhouseapp/', mark: () => 'social/facebook.png' },
  { id: 'github', label: 'GitHub', href: 'https://github.com/routerhouse', mark: (m) => `social/github-${m === 'dark' ? 'white' : 'black'}.svg` },
  // the label follows npm-state.json (registry.npmjs.org): "npm v0.2.0" once a package is on npm (owner 2026-12-13)
  shownVersion()
    ? { id: 'npm', label: `npm v${shownVersion()}`, href: ORG_URL, icon: 'package' }
    : { id: 'npm', label: 'npm: not yet', href: ORG_URL, icon: 'package', quiet: true },
];

export function button(b, mode) {
  const t = THEMES[mode];
  const H = 44, pad = 18, ic = 20, gap = 10;
  const fs = 15;
  const W = Math.ceil(pad + ic + gap + measure('geist600', fs, b.label) + pad + 2);
  const prim = b.kind === 'primary';
  const fill = prim ? t.accent : t.surface;
  const stroke = prim ? t.accent : t.line2;
  const ink = prim ? t.onAccent : b.quiet ? t.muted : t.ink;
  const parts = [`<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${(H - 2) / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`];
  const iy = (H - ic) / 2;
  if (b.mark) parts.push(img(b.mark(mode), pad, iy, ic, ic));
  else parts.push(icon(b.icon, pad, iy, ic, ink));
  parts.push(text('geist600', fs, b.label, pad + ic + gap, H / 2 + 5.5, ink));
  return svg(W, H, b.label, parts.join(''));
}

// ---------- how it works ----------
const STEPS = [
  { icon: 'search', title: 'Quote', body: ['Your app asks', 'api.routerhouse.xyz'] },
  { icon: 'git-compare-arrows', title: 'Compare', body: ['Every venue on the chain,', 'ranked after fees'] },
  { icon: 'file-check', title: 'One order', body: ['An unsigned transaction,', 'simulated first'] },
  { icon: 'wallet', title: 'You sign', body: ['In your own wallet.', 'RouterHouse holds no key'] },
];
export function howItWorks(mode, narrow = false) {
  const t = THEMES[mode];
  // wide: four cards in a row (1280). narrow: 2 x 2, larger type (720).
  const W = narrow ? 720 : 1280, L = narrow ? 48 : 64, cols = narrow ? 2 : 4;
  const gapX = narrow ? 16 : 40, cw = (W - 2 * L - gapX * (cols - 1)) / cols, ch = narrow ? 212 : 148, z = narrow ? 1.3 : 1;
  const rows = Math.ceil(STEPS.length / cols), H = 72 + rows * ch + (rows - 1) * 16 + 40;
  const parts = [grid('g', t), `<rect width="${W}" height="${H}" rx="20" fill="${t.bg}"/>`, `<rect width="${W}" height="${H}" rx="20" fill="url(#g)"/>`,
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="${t.line}"/>`];
  parts.push(text('mono500', 13 * z, 'HOW IT WORKS', L, 48, t.muted));
  STEPS.forEach((s, i) => {
    const x = L + (i % cols) * (cw + gapX), y = 72 + Math.floor(i / cols) * (ch + 16);
    const last = i === STEPS.length - 1, bx = 40 * z;
    parts.push(`<rect x="${r1(x)}" y="${y}" width="${r1(cw)}" height="${ch}" rx="16" fill="${t.surface}" stroke="${last ? t.accent : t.line2}" stroke-width="${last ? 2 : 1}"/>`);
    parts.push(`<rect x="${r1(x + 20)}" y="${y + 20}" width="${bx}" height="${bx}" rx="10" fill="${last ? t.accent : t.surface2}"/>`);
    parts.push(icon(s.icon, r1(x + 20 + bx / 2 - 10 * z), r1(y + 20 + bx / 2 - 10 * z), 20 * z, last ? t.onAccent : t.ink));
    parts.push(text('mono500', 13 * z, `0${i + 1}`, r1(x + cw - 20), y + 44 * z, t.muted, 'end'));
    parts.push(text('sora600', 22 * z, s.title, r1(x + 20), y + 94 * z + (narrow ? 4 : 0), t.ink));
    s.body.forEach((l, j) => parts.push(text('geist400', 15 * z, l, r1(x + 20), y + (118 + j * 20) * z + (narrow ? 8 : 0), t.muted)));
    if (!last && !narrow) {
      const ax = x + cw + 6, bx2 = x + cw + gapX - 6, ay = y + 74;
      parts.push(`<path d="M${r1(ax)} ${ay}H${r1(bx2)}" stroke="${t.line2}" stroke-width="2" stroke-linecap="round"/>`);
      parts.push(`<path d="M${r1(bx2 - 6)} ${ay - 5}L${r1(bx2)} ${ay}L${r1(bx2 - 6)} ${ay + 5}" fill="none" stroke="${t.line2}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
      parts.push(`<circle cx="${r1(ax)}" cy="${ay}" r="4" fill="${t.accent}" class="dot" style="--dx:${r1(bx2 - ax - 8)}px;animation-delay:${i * 0.6}s"/>`);
    }
  });
  const style = narrow ? '' : `.dot{opacity:0;animation:dot 1.8s ease-in-out infinite}@keyframes dot{0%{transform:translateX(0);opacity:0}15%{opacity:1}85%{opacity:1}100%{transform:translateX(var(--dx));opacity:0}}@media (prefers-reduced-motion:reduce){.dot{animation:none;opacity:0}}`;
  return svg(W, H, 'How RouterHouse works: 1 your app asks for a quote, 2 RouterHouse compares every venue on the chain ranked after fees, 3 you get one unsigned order simulated first, 4 your user signs in their own wallet.', parts.join(''), style);
}

// ---------- chains ----------
export const CHAINS = [
  { f: 'base.svg', name: 'Base' },
  { f: 'bnb.svg', name: 'BNB Chain' },
  { f: 'robinhood.svg', name: 'Robinhood Chain' },
  { f: 'elysium.svg', name: 'Kinetiq Elysium' },
  { f: 'solana.svg', name: 'Solana' },
  { f: 'anubis.svg', name: 'Anubis' },
];
export function chains(mode, narrow = false) {
  const t = THEMES[mode];
  // wide: 3 x 2 (1280). narrow: 2 x 3, larger type (720).
  const W = narrow ? 720 : 1280, L = narrow ? 48 : 64, cols = narrow ? 2 : 3, z = narrow ? 1.3 : 1;
  const gap = 16, cw = (W - 2 * L - gap * (cols - 1)) / cols, ch = r1(68 * z), rows = Math.ceil(CHAINS.length / cols);
  const H = 64 + rows * ch + (rows - 1) * gap + 40;
  const parts = [`<rect width="${W}" height="${H}" rx="20" fill="${t.bg}"/>`, `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="${t.line}"/>`];
  parts.push(text('mono500', 13 * z, 'LIVE ON SIX CHAINS', L, 42, t.muted));
  CHAINS.forEach((c, i) => {
    const x = L + (i % cols) * (cw + gap), y = 64 + Math.floor(i / cols) * (ch + gap), m = 40 * z;
    parts.push(`<rect x="${r1(x)}" y="${y}" width="${r1(cw)}" height="${ch}" rx="14" fill="${t.surface}" stroke="${t.line2}"/>`);
    parts.push(img(`chains/${c.f}`, r1(x + 14 * z), r1(y + (ch - m) / 2), m, m));
    parts.push(text('geist600', 17 * z, c.name, r1(x + 14 * z + m + 14), r1(y + ch / 2 - 1), t.ink));
    parts.push(`<circle cx="${r1(x + 14 * z + m + 18)}" cy="${r1(y + ch / 2 + 15 * z)}" r="${r1(3.5 * z)}" fill="${t.up}"/>`);
    parts.push(text('mono500', 12 * z, 'live', r1(x + 14 * z + m + 28 * z), r1(y + ch / 2 + 19 * z), t.muted));
  });
  return svg(W, H, `Live on six chains: ${CHAINS.map((c) => c.name).join(', ')}.`, parts.join(''));
}

// ---------- features ----------
export const FEATURES = [
  { icon: 'git-compare-arrows', title: 'Every venue compared', body: 'Each quote lists the venues it checked and how each one compares with the chosen route.' },
  { icon: 'scale', title: 'Ranked on what you receive', body: 'Routes are ranked on the amount out minus that route\'s network fee.' },
  { icon: 'shield-check', title: 'Price and token checks', body: 'A fair-price check and a token safety check come with every quote, before anyone signs.' },
  { icon: 'pen-line', title: 'Your user signs', body: 'Orders are unsigned transactions, simulated first. RouterHouse never holds a key or funds.' },
  { icon: 'webhook', title: 'Webhooks', body: 'Signed order.filled, order.failed and order.expired events for your API key.' },
  { icon: 'code-xml', title: 'Free to integrate', body: 'TypeScript, React, widget, CLI, Python and Go. Try it without a key at a small rate limit.' },
];
export function features(mode, narrow = false) {
  const t = THEMES[mode];
  // wide: 3 x 2 (1280). narrow: one column, larger type (720).
  const W = narrow ? 720 : 1280, L = narrow ? 48 : 64, cols = narrow ? 1 : 3, z = narrow ? 1.35 : 1;
  const cw = (W - 2 * L - 16 * (cols - 1)) / cols;
  const body = FEATURES.map((f) => wrap('geist400', 15 * z, f.body, cw - 40).slice(0, 3));
  const chOf = (i) => (narrow ? 108 + body[i].length * 21 * z : 140);
  const H = 64 + FEATURES.reduce((a, _, i) => a + (i % cols === 0 ? (narrow ? chOf(i) : 140) + 16 : 0), 0) + 16;
  const parts = [grid('g', t), `<rect width="${W}" height="${r1(H)}" rx="20" fill="${t.bg}"/>`, `<rect width="${W}" height="${r1(H)}" rx="20" fill="url(#g)"/>`,
    `<rect x=".5" y=".5" width="${W - 1}" height="${r1(H - 1)}" rx="19.5" fill="none" stroke="${t.line}"/>`];
  parts.push(text('mono500', 13 * z, 'WHAT IT DOES TODAY', L, 44, t.muted));
  let y = 64;
  FEATURES.forEach((f, i) => {
    const x = L + (i % cols) * (cw + 16), ch = chOf(i), bx = 40 * z;
    parts.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(cw)}" height="${r1(ch)}" rx="16" fill="${t.surface}" stroke="${t.line2}"/>`);
    parts.push(`<rect x="${r1(x + 20)}" y="${r1(y + 20)}" width="${r1(bx)}" height="${r1(bx)}" rx="10" fill="${t.surface2}"/>`);
    parts.push(icon(f.icon, r1(x + 20 + bx / 2 - 10 * z), r1(y + 20 + bx / 2 - 10 * z), 20 * z, t.accentText));
    parts.push(text('sora600', 19 * z, f.title, r1(x + 36 + bx), r1(y + 20 + bx / 2 + 7 * z), t.ink));
    body[i].forEach((l, j) => parts.push(text('geist400', 15 * z, l, r1(x + 20), r1(y + 20 + bx + 32 * z + j * 21 * z), t.muted)));
    if (i % cols === cols - 1) y += ch + 16;
  });
  return svg(W, r1(H), `What RouterHouse does today: ${FEATURES.map((f) => `${f.title}. ${f.body}`).join(' ')}`, parts.join(''));
}

// ---------- write ----------
export function files() {
  const out = {};
  for (const m of ['dark', 'light']) {
    for (const b of BANNERS) {
      out[`banner/${b.id}-${m}.svg`] = banner(b, m);
      out[`banner/${b.id}-${m}-narrow.svg`] = banner(b, m, true);
    }
    for (const b of BUTTONS) out[`buttons/${b.id}-${m}.svg`] = button(b, m);
    for (const n of [false, true]) {
      const sfx = `${m}${n ? '-narrow' : ''}.svg`;
      out[`how-it-works-${sfx}`] = howItWorks(m, n);
      out[`chains-${sfx}`] = chains(m, n);
      out[`features-${sfx}`] = features(m, n);
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let drift = 0;
  for (const [f, s] of Object.entries(files())) {
    const u = new URL(f, OUT);
    if (check) {
      if (!existsSync(u) || readFileSync(u, 'utf8') !== s) { console.error(`brand/github/${f} differs (node tools/brand/github.mjs)`); drift++; }
    } else {
      mkdirSync(new URL('.', u), { recursive: true });
      writeFileSync(u, s);
    }
  }
  if (drift) process.exit(1);
}
