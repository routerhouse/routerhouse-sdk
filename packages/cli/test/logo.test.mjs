// The Roofline mark in the terminal (logo.ts): drawn from the kit SVG's geometry, three image protocols, half blocks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { raster, png, blocks, kitty, iterm, sixel, logoMode, ROOFLINE } from '../dist/logo.js';
import { welcome } from '../dist/brand.js';

test('the geometry is the kit SVG (brand/mark-roofline-on-dark.svg)', () => {
  const svg = readFileSync(new URL('../../../brand/mark-roofline-on-dark.svg', import.meta.url), 'utf8');
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /M10 29 32 11l22 18" stroke-width="6"/);
  assert.match(svg, /M15 52l17-21 17 21M32 52V31" stroke-width="4"/);
  for (const d of ROOFLINE.cream.discs) assert.match(svg, new RegExp(`cx="${d.x}" cy="${d.y}" r="${d.r}" fill="#FEF4E3"`));
  assert.match(svg, /cx="32" cy="31" r="6.5" fill="#FD7716"/);
});

test('raster: the route dot is ember, the roof apex and venue dots cream, the corners empty', () => {
  const n = 64, { cream, ember } = raster(n);
  assert.equal(ember[31 * n + 32], 1);
  assert.equal(cream[11 * n + 32], 1);
  for (const x of [15, 32, 49]) assert.equal(cream[52 * n + x], 1);
  assert.equal(cream[0] + ember[0], 0);
  assert.equal(cream[63 * n + 63] + ember[63 * n + 63], 0);
});

test('png: a valid RGBA PNG of the asked size', () => {
  const p = png(64);
  assert.deepEqual([...p.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(p.readUInt32BE(16), 64);
  assert.equal(p.readUInt32BE(20), 64);
  assert.equal(p[25], 6, 'colour type RGBA');
  const idat = p.indexOf('IDAT');
  const raw = inflateSync(p.subarray(idat + 4, idat + 4 + p.readUInt32BE(idat - 4)));
  assert.equal(raw.length, 64 * (64 * 4 + 1));
});

test('blocks: 24-bit half blocks in the kit colours, size/2 lines', () => {
  const b = blocks(20);
  assert.equal(b.length, 10);
  const all = b.join('\n');
  assert.match(all, /38;2;253;119;22/, 'ember');
  assert.match(all, /38;2;254;244;227/, 'cream');
  assert.match(all, /[▀▄█]/);
});

test('kitty, iterm and sixel escapes are well formed', () => {
  const k = kitty(16, 8, 128);
  assert.ok(k.startsWith('\x1b_Ga=T,f=100,'));
  assert.ok(k.endsWith('\x1b\\'));
  for (const part of k.split('\x1b\\').filter(Boolean)) assert.ok(part.split(';')[1].length <= 4096);
  const i = iterm(16);
  assert.ok(i.startsWith('\x1b]1337;File=') && i.endsWith('\x07') && i.includes('inline=1'));
  const s = sixel(48);
  assert.ok(s.startsWith('\x1bPq') && s.endsWith('\x1b\\'));
  assert.match(s, /#2;2;99;47;9/, 'ember in sixel percent RGB');
});

test('logoMode follows the terminal; colour off is always text; ROUTERHOUSE_LOGO wins', () => {
  assert.equal(logoMode(false, { KITTY_WINDOW_ID: '1' }), 'text');
  assert.equal(logoMode(true, { KITTY_WINDOW_ID: '1' }), 'kitty');
  assert.equal(logoMode(true, { TERM_PROGRAM: 'ghostty' }), 'kitty');
  assert.equal(logoMode(true, { TERM_PROGRAM: 'iTerm.app' }), 'iterm');
  assert.equal(logoMode(true, { TERM_PROGRAM: 'WezTerm' }), 'iterm');
  assert.equal(logoMode(true, { TERM: 'foot' }), 'sixel');
  assert.equal(logoMode(true, { WT_SESSION: 'x' }), 'blocks');
  assert.equal(logoMode(true, { COLORTERM: 'truecolor' }), 'blocks');
  assert.equal(logoMode(true, { KITTY_WINDOW_ID: '1', TMUX: '/tmp/x' }), 'blocks');
  assert.equal(logoMode(true, {}), 'text');
  assert.equal(logoMode(true, { ROUTERHOUSE_LOGO: 'sixel' }), 'sixel');
  assert.equal(logoMode(true, { ROUTERHOUSE_LOGO: 'off' }), 'off');
});

test('welcome: no escapes without colour; blocks beside the wordmark; links always listed', () => {
  const plain = welcome({ color: false }, '0.2.0', { COLORTERM: 'truecolor' });
  assert.doesNotMatch(plain, /\x1b/);
  assert.match(plain, /https:\/\/docs\.routerhouse\.xyz/);
  const b = welcome({ color: true }, '0.2.0', { COLORTERM: 'truecolor' });
  assert.match(b, /▀|▄|█/);
  assert.match(b, /Router.*House/);
  const k = welcome({ color: true }, '0.2.0', { KITTY_WINDOW_ID: '1' });
  assert.ok(k.includes('\x1b_G'));
  assert.match(k, /https:\/\/routerhouse\.xyz/);
});
