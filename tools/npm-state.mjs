// npm-state: what registry.npmjs.org serves for each public RouterHouse package, kept in npm-state.json. Every text that
// says whether a package is on npm (README pills and lines, AGENTS.md, the agent skill, create-routerhouse's PUBLISHED)
// is generated from that file, so "soon" is never hand-written again (owner 2026-12-13).
//   node tools/npm-state.mjs --check   registry vs npm-state.json, then --scan (CI live job + hourly workflow)
//   node tools/npm-state.mjs --write   npm-state.json from the registry, then regenerate everything that reads it
//   node tools/npm-state.mjs --scan    no text says "soon"/"not on npm" for a package npm serves, and no install line
//                                      names a package npm does not serve (offline: reads npm-state.json only)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const FILE = join(ROOT, 'npm-state.json');
/** The packages owner-publish.sh uploads (same order). @routerhouse/stealth is private and never listed. */
export const PACKAGES = ['@routerhouse/sdk', '@routerhouse/mcp', '@routerhouse/react', '@routerhouse/widget', '@routerhouse/react-native', 'routerhouse', 'create-routerhouse'];
export const ORG_URL = 'https://www.npmjs.com/org/routerhouse';

export function loadState(file = FILE) {
  const j = JSON.parse(readFileSync(file, 'utf8'));
  for (const p of PACKAGES) if (!(p in j.packages)) throw new Error(`npm-state.json: ${p} missing`);
  return j;
}
const S = loadState();
/** the published version of a package, or null */
export const version = (name, s = S) => s.packages[name] ?? null;
export const onNpm = (name, s = S) => version(name, s) !== null;
/** the version shown on the npm button: @routerhouse/sdk's, else any published one; null = nothing on npm */
export const shownVersion = (s = S) => version('@routerhouse/sdk', s) ?? PACKAGES.map((p) => version(p, s)).find(Boolean) ?? null;

/** registry.npmjs.org latest per package (null on 404; staged-publish placeholders 0.0.0-stage never count) */
export async function readRegistry(fetchImpl = fetch) {
  const out = {};
  for (const p of PACKAGES) {
    const r = await fetchImpl(`https://registry.npmjs.org/${p.replace('/', '%2f')}`, { headers: { accept: 'application/vnd.npm.install-v1+json' } });
    if (r.status === 404) { out[p] = null; continue; }
    if (!r.ok) throw new Error(`registry ${p}: HTTP ${r.status}`);
    const j = await r.json();
    const v = j['dist-tags']?.latest ?? null;
    out[p] = v && !/^0\.0\.0-stage/.test(v) && j.versions?.[v] ? v : null;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------ the text guard
const TEXT_EXT = /\.(md|html|svg)$/;
// generators that hold both branches (readmes.mjs, brand/github.mjs, examples-repo.mjs) are not scanned: their output is
const GENERATORS = ['scripts/owner-publish.sh'];
const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'hosted-dist', 'docs-dist', '.stack', '.turbo', 'coverage']);
const SKIP_FILE = /(^|\/)CHANGELOG\.md$/;
function files(dir = ROOT, out = []) {
  for (const n of readdirSync(dir)) {
    if (SKIP_DIR.has(n)) continue;
    const f = join(dir, n); const st = statSync(f);
    if (st.isDirectory()) files(f, out);
    else { const rel = relative(ROOT, f).split(sep).join('/'); if ((TEXT_EXT.test(n) && !SKIP_FILE.test(rel)) || GENERATORS.includes(rel)) out.push(rel); }
  }
  return out;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/**
 * -> [] or the problems: a "soon"/"not on npm" phrase while npm serves the package it is about (or, for the generic
 * phrases, while npm serves any RouterHouse package), or an npm/npx line for a package npm does not serve.
 */
export function scan(s = S, list = files(), read = (f) => readFileSync(join(ROOT, f), 'utf8')) {
  const bad = [];
  const any = PACKAGES.some((p) => onNpm(p, s));
  const generic = [/npm: soon/i, /nothing is published (on npm )?yet/i, /from a clone until npm/i, /npm packages are \*\*not published yet\*\*/i, /not on npm yet/i];
  for (const f of list) {
    const lines = read(f).split('\n');
    lines.forEach((l, i) => {
      const at = `${f}:${i + 1}`;
      if (any) for (const re of generic) if (re.test(l)) bad.push(`${at}: says "${l.match(re)[0]}" but npm serves RouterHouse ${shownVersion(s)}`);
      for (const p of PACKAGES) {
        const P = esc(p);
        if (onNpm(p, s)) {
          for (const re of [new RegExp(`\`?${P}\`? is not (published|on npm)`, 'i'), new RegExp(`until \`?${P}\`? (is|are) (on npm|published)`, 'i'), new RegExp(`once \`?${P}\`? is on npm`, 'i')]) {
            if (re.test(l)) bad.push(`${at}: says ${p} is not on npm, npm serves ${version(p, s)}`);
          }
        } else if (new RegExp(`(npm (i|install|add)( -[\\w-]+)* (\\S+ )*${P}(@|\\s|$|\`))|(npx (-y )?${P}(\\s|$|\`|@))|(npm create ${esc(p.replace(/^create-/, ''))}\\b)`).test(l) && p !== 'routerhouse') {
          bad.push(`${at}: an install line for ${p}, which npm does not serve`);
        }
      }
    });
  }
  return bad;
}

// -------------------------------------------------------------------------------------------------------------- write
/** the PUBLISHED line of create-routerhouse (a published starter cannot read this repo's json) */
export function publishedLine(s = S) {
  return `export const PUBLISHED = { sdk: ${onNpm('@routerhouse/sdk', s)}, widget: ${onNpm('@routerhouse/widget', s)} };`;
}
function syncCreate(s) {
  const f = join(ROOT, 'packages/create-routerhouse/bin/create.mjs');
  const cur = readFileSync(f, 'utf8');
  const next = cur.replace(/export const PUBLISHED = \{[^}]*\};/, publishedLine(s));
  if (next !== cur) writeFileSync(f, next);
}

async function main(argv) {
  if (argv.includes('--scan')) {
    const bad = scan(); bad.forEach((b) => console.error(b));
    if (bad.length) process.exit(1); console.log(`npm text guard: ${files().length} files, 0 problems`); return;
  }
  const reg = await readRegistry();
  const diff = PACKAGES.filter((p) => (reg[p] ?? null) !== version(p));
  if (argv.includes('--write')) {
    const next = { ...JSON.parse(readFileSync(FILE, 'utf8')), checkedAt: new Date().toISOString(), packages: Object.fromEntries(PACKAGES.map((p) => [p, reg[p]])) };
    if (diff.length) writeFileSync(FILE, JSON.stringify(next, null, 2) + '\n');
    const s = loadState();
    syncCreate(s);
    execFileSync(process.execPath, [join(ROOT, 'tools/brand/github.mjs')], { stdio: 'inherit', cwd: ROOT });
    execFileSync(process.execPath, [join(ROOT, 'tools/readmes.mjs')], { stdio: 'inherit', cwd: ROOT });
    console.log(diff.length ? `npm-state.json updated: ${diff.map((p) => `${p} ${version(p) ?? 'none'} -> ${reg[p] ?? 'none'}`).join(', ')}` : 'npm-state.json already matches the registry');
    return;
  }
  // --check (default)
  for (const p of diff) console.error(`npm-state.json says ${p} ${version(p) ?? 'not on npm'}, registry.npmjs.org serves ${reg[p] ?? 'nothing'}: run node tools/npm-state.mjs --write`);
  const bad = scan(); bad.forEach((b) => console.error(b));
  if (publishedLine() !== (readFileSync(join(ROOT, 'packages/create-routerhouse/bin/create.mjs'), 'utf8').match(/export const PUBLISHED = \{[^}]*\};/) ?? [])[0]) { console.error('create-routerhouse PUBLISHED differs from npm-state.json: node tools/npm-state.mjs --write'); bad.push('create'); }
  if (diff.length || bad.length) process.exit(1);
  console.log(`npm-state.json = registry.npmjs.org (${PACKAGES.map((p) => `${p}@${version(p) ?? '-'}`).join(', ')}); text guard 0 problems`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main(process.argv.slice(2));
