// npm-state.json drives every "is it on npm" text. Offline tests: the live comparison with registry.npmjs.org runs in the
// CI live job and the hourly npm-state workflow (node tools/npm-state.mjs --check).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PACKAGES, loadState, scan, publishedLine, shownVersion, readRegistry } from './npm-state.mjs';
import { npmBlock, LINKS, LIVE } from './readmes.mjs';

const none = { packages: Object.fromEntries(PACKAGES.map((p) => [p, null])) };
const all = { packages: Object.fromEntries(PACKAGES.map((p) => [p, '0.2.0'])) };

test('npm-state.json lists exactly the packages owner-publish.sh uploads', () => {
  const s = loadState();
  assert.deepEqual(Object.keys(s.packages).sort(), [...PACKAGES].sort());
  const order = readFileSync(new URL('../scripts/owner-publish.sh', import.meta.url), 'utf8').match(/ORDER=\(([^)]*)\)/)[1].match(/"([^"]+)"/g).map((x) => x.slice(1, -1));
  assert.deepEqual(order, PACKAGES);
});

test('the repo text matches npm-state.json: no "soon" for a published package, no install line for an unpublished one', () => {
  assert.deepEqual(scan(), []);
});

test('the guard catches both kinds of drift', () => {
  const files = ['a.md'];
  const soon = () => '- MCP: `npx routerhouse mcp`. npm: soon. Until then, from a clone.\n`@routerhouse/widget` is not published yet\n';
  const bad = scan(all, files, soon);
  assert.ok(bad.some((b) => /npm: soon/.test(b)) && bad.some((b) => /@routerhouse\/widget is not on npm/.test(b)), bad.join('\n'));
  const install = () => 'npm install @routerhouse/sdk\nnpm create routerhouse@latest app\n';
  const bad2 = scan(none, files, install);
  assert.ok(bad2.some((b) => /@routerhouse\/sdk, which npm does not serve/.test(b)) && bad2.some((b) => /create-routerhouse, which npm does not serve/.test(b)), bad2.join('\n'));
  assert.deepEqual(scan(all, files, install), []);
});

test('create-routerhouse PUBLISHED follows npm-state.json', () => {
  const src = readFileSync(new URL('../packages/create-routerhouse/bin/create.mjs', import.meta.url), 'utf8');
  assert.equal(src.match(/export const PUBLISHED = \{[^}]*\};/)[0], publishedLine());
  assert.equal(publishedLine(none), 'export const PUBLISHED = { sdk: false, widget: false };');
});

test('generated text: the npm button, the Live row and the README lines carry the version', () => {
  const v = shownVersion();
  const npm = LINKS.find(([id]) => id === 'npm');
  const row = LIVE.find(([, f]) => f === 'npm packages');
  if (v) {
    assert.match(npm[2], new RegExp(`npm v${v.replace(/\./g, '\\.')}`));
    assert.equal(row[0], 'Live');
    for (const id of ['packages', 'org', 'agents-note', 'create', 'starters', 'skill-widget', 'skill-src']) assert.doesNotMatch(npmBlock(id), /soon|not on npm yet|from a clone/i, id);
  } else assert.equal(row[0], 'Soon');
});

test('readRegistry: a 404 is "not on npm", a staged-publish placeholder never counts', async () => {
  const f = async (u) => {
    if (u.includes('mcp')) return { ok: false, status: 404 };
    if (u.includes('react-native')) return { ok: true, status: 200, json: async () => ({ 'dist-tags': { latest: '0.0.0-stage' }, versions: { '0.0.0-stage': {} } }) };
    return { ok: true, status: 200, json: async () => ({ 'dist-tags': { latest: '0.2.0' }, versions: { '0.2.0': {} } }) };
  };
  const r = await readRegistry(f);
  assert.equal(r['@routerhouse/mcp'], null);
  assert.equal(r['@routerhouse/react-native'], null);
  assert.equal(r['@routerhouse/sdk'], '0.2.0');
});
