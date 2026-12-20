// The three bins (routerhouse, routerhouse-mcp, create-routerhouse) open --help and --version with the same mark:
// the Roofline kit file rendered to six ASCII lines. This holds the three copies to those lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const MARK = ['    .+@@+.', '  -#@+..+@#-', ' %#- =@@= -#%', '    .#@@#.', '  :=#:**:#=:', ' :@@ .@@. @@:'];
const LINE = `MARK = [${MARK.map((r) => `'${r}'`).join(', ')}];`;

test('one mark in the three bins', () => {
  for (const f of ['packages/cli/src/brand.ts', 'packages/mcp/src/brand.ts', 'packages/create-routerhouse/bin/create.mjs']) {
    assert.ok(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(LINE), `${f} carries the mark`);
  }
});
