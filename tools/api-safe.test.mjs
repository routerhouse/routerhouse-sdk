// What the API writes is text from outside: it must never become code, a second line of a file, or a path of its own.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { bruno, postman } from './gen-collections.mjs';
import { goClient, pythonClient } from './gen-clients.mjs';
import { apiReference } from './gen-docs.mjs';
import { render } from './gen-chains.mjs';
import { writeInside } from './api-safe.mjs';

const live = readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
const change = (f) => { const s = JSON.parse(live); f(s, s.paths['/v1/quote'].get); return s; };
const all = [(s) => pythonClient(s), (s) => goClient(s), (s) => bruno(s), (s) => postman(s), (s) => apiReference(s)];
const BAD = ['x"""\nOWNED = 1\n"""', 'x\\', 'x"', 'x\\"""\nOWNED = 1\n#', 'x\nOWNED = 1', 'x\r\nOWNED = 1', 'x\u2028OWNED = 1', 'x\n}\nscript:pre-request {\n  OWNED = 1\n}', 'x\n## OWNED\n<img src=x onerror=OWNED> `<b>` \\`<script>OWNED</script>\\`'];
const withText = (t) => change((s, q) => { s.info.description = t; q.summary = t; q.description = t; for (const p of q.parameters) p.description = t; s.components.schemas.Quote.properties.chainId.description = t; });

test('a summary or description stays text in the Python client', () => {
  const py = ['python3', 'python'].find((c) => { try { execFileSync(c, ['-c', ''], { stdio: 'ignore' }); return true; } catch { return false; } });
  assert.ok(py, 'this test needs python');
  const names = (src) => execFileSync(py, ['-I', '-c', 'import ast,sys\nt=ast.parse(sys.stdin.buffer.read().decode("utf-8"))\nprint(len(list(t.body)), sum(isinstance(n,(ast.Call,ast.Assign,ast.Name)) for n in ast.walk(t)), any(getattr(n,"id","")=="OWNED" for n in ast.walk(t)))'], { input: src, encoding: 'utf8' }).trim();
  const clean = names(pythonClient(JSON.parse(live)).source);
  for (const t of BAD) assert.equal(names(pythonClient(withText(t)).source), clean, JSON.stringify(t));
});

test('a summary or description stays on its own line in Go, Bruno and the docs', () => {
  for (const t of BAD) {
    const s = withText(t);
    for (const l of goClient(s).split('\n')) if (l.includes('OWNED')) assert.match(l, /^\t?\/\/ /, JSON.stringify(t));
    for (const [f, x] of Object.entries(bruno(s))) for (const l of x.split('\n')) if (l.includes('OWNED')) assert.match(l, /^ {2}name: /, f);
    const ref = apiReference(s);
    for (const l of ref.split('\n')) { assert.doesNotMatch(l, /^(## OWNED|OWNED)/); assert.doesNotMatch(l.replace(/(?<![\\`])`[^`]+`(?!`)/g, ''), /<(img|script|b>)/, l.slice(0, 200)); }
  }
  assert.ok(render([{ chainId: 1, name: '"];OWNED()//\n', family: 'evm', nativeToken: 'x' }]).includes('"\\"];OWNED()//\\n"'));
});

test('a name that is not plain stops every generator', () => {
  const bad = {
    'operationId with a path': (s, q) => { q.operationId = '../../evil'; },
    'operationId with code': (s, q) => { q.operationId = 'a(self): OWNED\n    def b'; },
    'no operationId': (s, q) => { delete q.operationId; },
    'two operations with one name': (s, q) => { q.operationId = 'getORDER'; },
    path: (s) => { s.paths['/v1/a"+OWNED+"'] = s.paths['/v1/status']; },
    'path with ..': (s) => { s.paths['/v1/../x'] = s.paths['/v1/status']; },
    method: (s) => { s.paths['/v1/quote']['get"'] = { operationId: 'x' }; },
    parameter: (s, q) => { q.parameters[0].name = 'x=OWNED'; },
    tag: (s, q) => { q.tags = ['../x']; },
    schema: (s) => { s.components.schemas['A = OWNED'] = { type: 'object', properties: {} }; },
    field: (s) => { s.components.schemas.Quote.properties['x": OWNED, "y'] = { type: 'string' }; },
    'field of a body': (s) => { s.components.schemas.Quote.properties.route = { type: 'object', properties: { 'a b': {} } }; },
    ref: (s) => { s.components.schemas.Quote.properties.chainId = { $ref: '#/x/OWNED"' }; },
    'ref to nothing': (s) => { s.components.schemas.Quote.properties.chainId = { $ref: '#/components/schemas/Nope' }; },
    type: (s) => { s.components.schemas.Quote.properties.chainId = { type: 'x' }; },
    version: (s) => { s.info.version = '1"\nOWNED = "'; },
    'another address': (s) => { s.servers[0].url = 'https://api.example.com'; },
  };
  for (const [what, f] of Object.entries(bad)) for (const g of all) assert.throws(() => g(change(f)), /^Error: (the API|two operations|.* (has the unknown|points to))/, `${what} / ${g}`);
  for (const g of all) assert.ok(g(JSON.parse(live)));
});

test('nothing is written outside the folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rh-safe-'));
  try {
    for (const p of ['../evil', 'a/../../evil', '/evil-rh', '', '.']) assert.throws(() => writeInside(join(dir, 'in'), p, 'x'), /refused to write outside/, p);
    writeInside(join(dir, 'in'), 'a/b.txt', 'x');
    assert.deepEqual(readdirSync(dir), ['in']); assert.ok(existsSync(join(dir, 'in/a/b.txt')));
  } finally { rmSync(dir, { recursive: true }); }
});
