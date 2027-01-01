// RouterHouse terminal brand. Colours are the RouterHouse brand kit tokens
// (dark theme): ember accent #FD7716, cream ink #FEF4E3, muted #B5AA94. The mark is Roofline (owner pick 2026-12-08): a roof
// with the route dot branching to venues below. The welcome screen draws it from the kit SVG's geometry (logo.ts): as an
// image on terminals with an image protocol, in Unicode half blocks on truecolor terminals, as text elsewhere.
import { logoMode, blocks, logoImage } from './logo.js';

export const TOKENS = { accent: '#FD7716', ink: '#FEF4E3', muted: '#B5AA94', up: '#5BC26A', down: '#FF5C73' } as const;

export interface Style { color: boolean }

/** Colour only on a TTY, never with NO_COLOR, --json or TERM=dumb. FORCE_COLOR=1 turns it on (for screenshots). */
export function styleFor(opts: { json?: boolean; noColor?: boolean; isTTY?: boolean; env?: Record<string, string | undefined> }): Style {
  const env = opts.env ?? (typeof process !== 'undefined' ? process.env : {});
  if (opts.json || opts.noColor) return { color: false };
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return { color: false };
  if (env.FORCE_COLOR && env.FORCE_COLOR !== '0') return { color: true };
  if (env.TERM === 'dumb') return { color: false };
  return { color: !!opts.isTTY };
}

function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}`;
}
const paint = (st: Style, hex: string, s: string, bold = false): string =>
  st.color ? `\x1b[${bold ? '1;' : ''}38;2;${rgb(hex)}m${s}\x1b[0m` : s;

export const accent = (st: Style, s: string, bold = false) => paint(st, TOKENS.accent, s, bold);
export const ink = (st: Style, s: string, bold = false) => paint(st, TOKENS.ink, s, bold);
export const muted = (st: Style, s: string) => paint(st, TOKENS.muted, s);

/** The Roofline mark (5 lines) beside the wordmark. Roof in ink, the route dot and its branches in ember. */
export function banner(st: Style, version: string): string {
  const roof = (s: string) => ink(st, s, true);
  const route = (s: string) => accent(st, s, true);
  const lines = [
    `   ${roof('╱╲')}`,
    `  ${roof('╱  ╲')}     ${ink(st, 'Router', true)}${accent(st, 'House', true)}`,
    `   ${route(' ●')}      ${muted(st, `by Gully Core · v${version}`)}`,
    `   ${route('╱ ╲')}`,
    `  ${route('●   ●')}    ${muted(st, 'one swap API across chains')}`,
  ];
  return lines.join('\n');
}

/** The mark for --help and --version: the Roofline kit file (gully-ops sites/_shared/family-strip/marks/routerhouse-mark-on-dark.svg) rendered to six lines of ASCII by ink coverage: a rendering of the kit file, not a redraw. tools/cli-brand.test.mjs holds the three bins to the same lines. */
export const MARK = ['    .+@@+.', '  -#@+..+@#-', ' %#- =@@= -#%', '    .#@@#.', '  :=#:**:#=:', ' :@@ .@@. @@:'];
export const SITE = 'https://routerhouse.xyz';
export const DOCS = 'https://docs.routerhouse.xyz';
/**
 * Opens `--help` and `--version` on a colour terminal: the mark (the route dot in ember, the rest in cream), the name,
 * the version, the site and the docs. '' with NO_COLOR, --no-color, --json, TERM=dumb and on a pipe, so scripts read
 * the same plain lines as before.
 */
export function brandBlock(st: Style, version: string): string {
  if (!st.color) return '';
  const beside = [`${ink(st, 'Router', true)}${accent(st, 'House', true)}`, muted(st, `by Gully Core · v${version}`), '', `${muted(st, 'site')}  ${accent(st, SITE)}`, `${muted(st, 'docs')}  ${accent(st, DOCS)}`, ''];
  return MARK.map((row, i) => `  ${(i === 3 ? accent : ink)(st, row.padEnd(13), true)}${beside[i] ? `  ${beside[i]}` : ''}`).join('\n');
}
/** One-line header for command output: small mark + wordmark. */
export function header(st: Style): string {
  return `${ink(st, '╱╲', true)} ${ink(st, 'Router', true)}${accent(st, 'House', true)}`;
}

/** A one-line next-step hint. */
export function hint(st: Style, s: string): string {
  return muted(st, `next: ${s}`);
}

/**
 * The places RouterHouse lives (all answer today). Shown on the welcome screen. A short pick from the repo's one list
 * (tools/links.mjs, the owner's community list of 2026-12-13); "All links" leads to the rest. tools/links.test.mjs
 * holds every row here to that list.
 */
export const LINKS: ReadonlyArray<readonly [string, string]> = [
  ['Website', 'https://routerhouse.xyz'],
  ['Docs', 'https://docs.routerhouse.xyz/'],
  ['Blog', 'https://blog.routerhouse.xyz/'],
  ['Status', 'https://status.routerhouse.xyz'],
  ['GitHub', 'https://github.com/routerhouse'],
  ['X', 'https://x.com/RouterHouse'],
  ['Discord', 'https://discord.gg/nN5ZBJpZVm'],
  ['Telegram', 'https://t.me/Router_House'],
  ['Bot', 'https://t.me/routerhousebot'],
  ['YouTube', 'https://www.youtube.com/@Router_House'],
  ['All links', 'https://linktr.ee/routerhouse'],
];

/**
 * The welcome screen (bare `routerhouse`, `init`, `doctor`): the Roofline mark drawn large in kit colours (roof,
 * branches and venue dots in cream, the route dot in ember, as in the kit file), one line on what it does, the links.
 * Plain text with no colour codes on NO_COLOR, pipes and --no-color; never printed with --json.
 */
export function welcome(st: Style, version: string, env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}): string {
  const mode = logoMode(st.color, env);
  const c = (s: string) => ink(st, s, true);
  const dot = accent(st, '●', true);
  const mark = [
    `      ${c('╱╲')}`,
    `    ${c('╱    ╲')}`,
    `  ${c('╱        ╲')}`,
    `       ${dot}`,
    `     ${c('╱ │ ╲')}`,
    `    ${c('╱  │  ╲')}`,
    `   ${c('●   ●   ●')}`,
  ];
  const side = [
    '',
    `${ink(st, 'Router', true)}${accent(st, 'House', true)} ${muted(st, `by Gully Core · v${version}`)}`,
    '',
    'One swap API: every venue we route on a chain, compared.',
    'One order back for the user\'s own wallet to sign.',
    muted(st, 'This CLI reads only. It never signs or holds a key.'),
    '',
  ];
  const plainLen = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '').length;
  const links = LINKS.map(([k, u]) => `  ${muted(st, k.padEnd(10))}${accent(st, u)}`);
  if (mode === 'kitty' || mode === 'iterm' || mode === 'sixel') {
    return [`  ${logoImage(mode, 7)}`, ...side.filter((x, i) => x || i === 2).map((x) => (x ? `  ${x}` : '')), '', ...links].join('\n');
  }
  const art = mode === 'blocks' ? blocks(20).map((l) => ` ${l}`) : mode === 'off' ? [] : mark;
  const w = mode === 'blocks' ? 23 : 16;
  const rows = Math.max(art.length, side.length);
  const pad = Math.floor((rows - side.length) / 2);
  const top = Array.from({ length: rows }, (_, i) => {
    const m = art[i] ?? '', t = side[i - pad] ?? '';
    return mode === 'off' ? t : `${m}${' '.repeat(Math.max(1, w - plainLen(m)))}${t}`.trimEnd();
  });
  return [...top, '', ...links].join('\n');
}
