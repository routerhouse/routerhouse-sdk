// The RouterHouse banner for `routerhouse-mcp --help` and `--version`, and the links both carry.
// MARK is the Roofline kit file (gully-ops sites/_shared/family-strip/marks/routerhouse-mark-on-dark.svg) rendered to six lines of ASCII by ink coverage: a rendering of the kit file, not a redraw. Colours are the kit tokens (dark theme): cream ink #FEF4E3, ember #FD7716, muted #B5AA94.

export const LINKS = { site: 'https://routerhouse.xyz', docs: 'https://docs.routerhouse.xyz/ai-agents/' };

export const MARK = ['    .+@@+.', '  -#@+..+@#-', ' %#- =@@= -#%', '    .#@@#.', '  :=#:**:#=:', ' :@@ .@@. @@:'];

type Env = Record<string, string | undefined>;

/** The banner only on a colour terminal: never with NO_COLOR, TERM=dumb or a pipe. FORCE_COLOR=1 turns it on (screenshots). */
export function bannerOn(stream: { isTTY?: boolean } | undefined, env: Env): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR && env.FORCE_COLOR !== '0') return true;
  if (env.TERM === 'dumb') return false;
  return stream?.isTTY === true;
}

/** Six lines: the mark (route dot in ember, the rest in cream), the name, the version, site and docs. '' when off. */
export function banner(on: boolean, version: string): string {
  if (!on) return '';
  const c = (rgb: string, s: string, bold = false) => `\x1b[${bold ? '1;' : ''}38;2;${rgb}m${s}\x1b[0m`;
  const ink = '254;244;227', ember = '253;119;22', muted = '181;170;148';
  const beside = [`${c(ink, 'Router', true)}${c(ember, 'House', true)} ${c(muted, 'MCP server')}`, c(muted, `by Gully Core · v${version}`), '', `${c(muted, 'site')}  ${c(ember, LINKS.site)}`, `${c(muted, 'docs')}  ${c(ember, LINKS.docs)}`, ''];
  return MARK.map((row, i) => `  ${c(i === 3 ? ember : ink, row.padEnd(13), true)}${beside[i] ? `  ${beside[i]}` : ''}`).join('\n') + '\n';
}

/** `routerhouse-mcp --version`: the version and where its docs are, on one line. */
export const versionLine = (version: string): string => `routerhouse-mcp ${version} · ${LINKS.docs}`;
