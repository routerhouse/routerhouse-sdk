// The README art in brand/github/ is current (tools/brand/github.mjs --check), the marks it embeds are the official
// files byte for byte (brand/github/marks/SHA256SUMS), and it says nothing that is not true today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { BUTTONS, files } from './brand/github.mjs';

const MARKS = new URL('../brand/github/marks/', import.meta.url);

test('brand/github is current', () => {
  execFileSync(process.execPath, [new URL('./brand/github.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '--check'], { stdio: 'inherit' });
});

test('embedded marks are byte-identical to brand/github/marks/SHA256SUMS', () => {
  const lines = readFileSync(new URL('SHA256SUMS', MARKS), 'utf8').trim().split('\n');
  assert.ok(lines.length >= 15);
  for (const l of lines) {
    const [h, f] = l.split(/\s+\*?/);
    assert.equal(createHash('sha256').update(readFileSync(new URL(f, MARKS))).digest('hex'), h, f);
  }
});

test('art is small, has no script and no external file, and makes no false claim', () => {
  for (const [f, s] of Object.entries(files())) {
    assert.ok(Buffer.byteLength(s) < 300 * 1024, `${f} under 300 KB`);
    assert.doesNotMatch(s, /<script|<foreignObject|href="https?:/i, `${f}: no script, no external file`);
    assert.doesNotMatch(s, /best price|audited/i, f);
  }
});

test('the npm button follows npm-state.json: the published version, never "soon"', async () => {
  const { shownVersion } = await import('./npm-state.mjs');
  const npm = BUTTONS.find((b) => b.id === 'npm');
  assert.doesNotMatch(npm.label, /soon/);
  if (shownVersion()) assert.equal(npm.label, `npm v${shownVersion()}`);
  else assert.match(npm.label, /not yet/);
});
