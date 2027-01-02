// The writing half of the scheduled sync (tools/api-sync.sh): a patch it must not trust, and when it speaks up.
// Runs the script in a throwaway repo with a local remote and a stand-in for gh that keeps issues and pull requests in a file.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PINNED } from './hosted-pins.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const jq = spawnSync('jq', ['--version']).status === 0;
const dirs = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const ME = 'github-actions[bot]';
const GH = `#!/usr/bin/env node
const fs = require('fs'); const { execFileSync } = require('child_process');
const file = process.env.FAKE_GH; const db = JSON.parse(fs.readFileSync(file, 'utf8')); const a = process.argv.slice(2);
const opt = (...n) => { const i = a.findIndex((x) => n.includes(x)); return i < 0 ? undefined : a[i + 1]; };
const out = (v) => process.stdout.write(execFileSync('jq', ['-r', opt('-q') ?? '.'], { input: JSON.stringify(v) }));
const save = () => fs.writeFileSync(file, JSON.stringify(db)); const bot = { login: '${ME}', type: 'Bot' };
if (a[0] === 'api') {
  const p = a.find((x) => x.startsWith('repos/')); const m = p.match(/issues\\/(\\d+)(\\/comments)?/);
  if (m) { const i = db.issues.find((x) => x.number === +m[1]); out(m[2] ? i.comments : i); } else out(db.issues.filter((x) => x.state === 'open')); // the creator filter is GitHub's: the script must not lean on it
} else if (a[0] === 'issue' && a[1] === 'create') { db.issues.unshift({ number: 100 + db.issues.length, title: opt('--title'), body: opt('--body'), state: 'open', user: bot, comments: [] }); save(); }
else if (a[0] === 'issue') { const i = db.issues.find((x) => x.number === +a[2]); i.comments.push({ user: bot, body: opt('--body', '--comment') }); if (a[1] === 'close') i.state = 'closed'; save(); }
else if (a[0] === 'pr' && a[1] === 'list') out(db.prs.filter((p) => (opt('--state') === 'open') === (p.state === 'OPEN') && (!opt('--head') || p.headRefName === opt('--head'))));
else { console.error('not allowed here: gh ' + a.join(' ')); process.exit(9); }
`;
const FILES = ['openapi/openapi.json', 'README.md', 'integrations/wordpress/routerhouse-swap/routerhouse-swap.php', 'hosted/served.json', 'package.json', 'tools/api-sync.sh'];

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'rh-sync-')); dirs.push(dir);
  const work = join(dir, 'work'); const db = join(dir, 'gh.json'); const bin = join(dir, 'bin');
  const git = (...a) => execFileSync('git', a, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  mkdirSync(work); mkdirSync(bin); writeFileSync(join(bin, 'gh'), GH); chmodSync(join(bin, 'gh'), 0o755);
  execFileSync('git', ['init', '-q', '--bare', join(dir, 'origin.git')]);
  for (const f of FILES) cpSync(join(repo, f), join(work, f));
  git('init', '-q', '-b', 'main'); git('config', 'core.autocrlf', 'false'); git('config', 'user.name', 't'); git('config', 'user.email', 't@example.com');
  git('add', '-A'); git('commit', '-qm', 'start'); git('remote', 'add', 'origin', join(dir, 'origin.git')); git('push', '-q', 'origin', 'main');
  writeFileSync(db, JSON.stringify({ issues: [], prs: [] }));
  const s = {
    git, work, dir,
    get db() { return JSON.parse(readFileSync(db, 'utf8')); },
    edit(f) { const d = s.db; f(d); writeFileSync(db, JSON.stringify(d)); },
    /** make(work) changes files as the generate job would; the script then gets only the patch */
    run(make, { state = 'changed', base } = {}) {
      let patch = '';
      if (make) { if (typeof make === 'string') patch = make; else { make(work); git('add', '-A'); patch = git('diff', '--cached', '--binary', '--no-renames'); git('reset', '-q', '--hard'); git('clean', '-fdq'); } }
      writeFileSync(join(dir, 'p.patch'), patch);
      const r = spawnSync('bash', ['tools/api-sync.sh'], { cwd: work, encoding: 'utf8', env: { ...process.env, PATH: bin + (process.platform === 'win32' ? ';' : ':') + process.env.PATH, FAKE_GH: db, GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'routerhouse/routerhouse-sdk', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '7', GH_TOKEN: 'x', STATE: state, BASE: base ?? git('rev-parse', 'HEAD').trim(), PATCH: join(dir, 'p.patch') } });
      git('reset', '-q', '--hard', 'origin/main');
      return { code: r.status, text: r.stdout + r.stderr };
    },
    branches: () => git('ls-remote', '--heads', 'origin').trim().split('\n').map((l) => l.split('refs/heads/')[1]).filter((b) => b !== 'main'),
  };
  return s;
}
const put = (f, t) => (w) => { mkdirSync(dirname(join(w, f)), { recursive: true }); writeFileSync(join(w, f), t); };
const spec = (n) => put('openapi/openapi.json', `{"n":${n}}\n`);
const opts = { skip: jq || process.env.CI ? false : 'needs jq' }; // GitHub's runners have it: there it must run

test('only the generated files may change, and the whole patch is refused otherwise', opts, () => {
  const s = setup(); const php = FILES[2];
  const bad = {
    workflow: put('.github/workflows/x.yml', 'on: push\n'), 'another file beside a good one': (w) => { spec(1)(w); put('package.json', '{}\n')(w); },
    'this script': put('tools/api-sync.sh', 'echo hi\n'), 'a folder under collections': put('collections/bruno/a/b/c.bru', 'x\n'), 'code in collections': put('collections/bruno/run.mjs', 'x\n'),
    'code in a pinned file': (w) => writeFileSync(join(w, php), readFileSync(join(w, php), 'utf8') + "\nsystem('x');\n"),
    'a pinned file removed': (w) => rmSync(join(w, php)),
    'a link': 'diff --git a/collections/bruno/x.bru b/collections/bruno/x.bru\nnew file mode 120000\n--- /dev/null\n+++ b/collections/bruno/x.bru\n@@ -0,0 +1 @@\n+/etc/passwd\n\\ No newline at end of file\n',
    'a program': 'diff --git a/collections/bruno/x.bru b/collections/bruno/x.bru\nnew file mode 100755\n--- /dev/null\n+++ b/collections/bruno/x.bru\n@@ -0,0 +1 @@\n+x\n',
    'outside the repo': 'diff --git a/../x b/../x\nnew file mode 100644\n--- /dev/null\n+++ b/../x\n@@ -0,0 +1 @@\n+x\n', 'not a patch': 'hello\n', empty: '',
  };
  for (const [what, make] of Object.entries(bad)) { const r = s.run(make); assert.equal(r.code, 1, what); assert.match(r.text, /refused: /, `${what}: ${r.text}`); }
  assert.deepEqual(s.branches(), []); assert.ok(!existsSync(join(s.dir, 'x')));
  assert.equal(s.db.issues.length, 1, 'said once per run, in one issue');
  assert.match(s.run(spec(1), { base: 'abc' }).text, /main moved/);
});

test('every pinned file may get a new version and hash, and nothing else', opts, () => {
  const s = setup(); const sh = readFileSync(join(repo, 'tools/api-sync.sh'), 'utf8'); const pins = new RegExp(sh.match(/^PINS='(.*)'$/m)[1]);
  for (const p of PINNED) assert.match(p, pins);
  const r = s.run((w) => { for (const f of [FILES[1], FILES[2]]) { const t = readFileSync(join(w, f), 'utf8'); const n = t.replace(/sdk\/\d+\.\d+\.\d+\//g, 'sdk/9.9.9/').replace(/sha384-[A-Za-z0-9+/=]{64}/g, 'sha384-' + 'A'.repeat(64)); assert.notEqual(n, t); writeFileSync(join(w, f), n); } });
  assert.match(r.text, /red until the change is merged/, r.text); assert.equal(s.branches().length, 1);
});

test('a change is offered once; a second change is announced; nothing a person closed comes back', opts, () => {
  const s = setup();
  // somebody else's issue with the same title and mark is not ours
  s.edit((d) => d.issues.push({ number: 5, title: 'The kit is behind the live API', body: '<!-- api-sync --> <!-- api-sync:x -->', state: 'open', user: { login: 'someone', type: 'User' }, comments: [] }));
  assert.equal(s.run(spec(1)).code, 1); s.run(spec(1));
  let [one] = s.branches(); let d = s.db; const mine = () => s.db.issues.find((i) => i.user.type === 'Bot');
  assert.equal(d.issues.length, 2); assert.ok(mine().body.includes(`compare/main...${one}?expand=1`)); assert.equal(mine().comments.length, 0);
  assert.equal(s.git('show', '-s', '--format=%an', `origin/main`).trim(), 't');
  // a person opened it; the same content says nothing new until it is a day old
  s.edit((x) => x.prs.push({ number: 9, state: 'OPEN', headRefName: one, createdAt: new Date().toISOString(), isCrossRepository: false }));
  s.run(spec(1)); assert.equal(mine().comments.length, 0);
  s.edit((x) => { x.prs[0].createdAt = '2026-01-01T00:00:00Z'; }); s.run(spec(1)); s.run(spec(1));
  assert.equal(mine().comments.length, 1); assert.match(mine().comments[0].body, /#9.*more than 24 hours/);
  // the API changes again: said once, with the order of things
  s.run(spec(2)); s.run(spec(2)); const two = s.branches().find((b) => b !== one);
  assert.equal(mine().comments.length, 2); assert.match(mine().comments[1].body, /#9 no longer brings.*Close it first/); assert.ok(mine().comments[1].body.includes(two));
  // closed by a person, also with the branch gone: not offered again
  s.edit((x) => { x.prs = [{ number: 9, state: 'CLOSED', headRefName: one, createdAt: '2026-01-01T00:00:00Z', isCrossRepository: false }]; }); s.git('push', '-q', 'origin', `:${one}`);
  const r = s.run(spec(1)); assert.equal(r.code, 0); assert.match(r.text, /#9 held exactly this change/); assert.deepEqual(s.branches(), [two]); assert.equal(mine().comments.length, 2);
  // a fork's pull request with that branch name does not count
  s.edit((x) => { x.prs[0].isCrossRepository = true; }); s.run(spec(1)); assert.equal(s.branches().length, 2);
  // main matches again: only our own issue is closed
  assert.equal(s.run(null, { state: 'same' }).code, 0); assert.equal(mine().state, 'closed'); assert.equal(s.db.issues.find((i) => i.number === 5).state, 'open');
  // the generators stopped: one alert, not one every six hours
  s.run(null, { state: 'stopped' }); s.run(null, { state: 'stopped' }); assert.equal(s.db.issues.filter((i) => i.state === 'open' && i.user.type === 'Bot').length, 1);
  assert.equal(s.run(null, { state: '' }).code, 1);
});
