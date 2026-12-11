// Phone wallets in the widget (parity audit 2026-12-11, gap 1): documented deep links, marks byte-identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { phoneWallets } from '../dist/index.js';

const u = 'https://shop.example.org/swap?x=1';
test('documented deep links; Rabby copies; Phantom on Base only', () => {
  const b = Object.fromEntries(phoneWallets(8453, u).map((w) => [w.id, w.href]));
  assert.equal(b.metamask, 'https://metamask.app.link/dapp/shop.example.org/swap?x=1');
  assert.equal(b.trust, `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(u)}`);
  assert.equal(b.phantom, `https://phantom.com/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent('https://shop.example.org')}`);
  assert.equal(b.coinbase, `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}`);
  assert.equal(b.rabby, null);
  assert.ok(!phoneWallets(56, u).some((w) => w.id === 'phantom'));
});
test('marks are the files in assets/wallets, byte for byte, and match SHA256SUMS', () => {
  const dir = new URL('../assets/wallets/', import.meta.url);
  const sums = Object.fromEntries(fs.readFileSync(new URL('SHA256SUMS', dir), 'utf8').trim().split('\n').map((l) => { const [h, f] = l.split(/\s+\*?/); return [f, h]; }));
  const file = { metamask: 'metamask.svg', trust: 'trust.svg', phantom: 'phantom.svg', coinbase: 'coinbase-wallet.svg', rabby: 'rabby.svg' };
  for (const w of phoneWallets(8453, u)) {
    const bytes = fs.readFileSync(new URL(file[w.id], dir));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), sums[file[w.id]], w.id);
    assert.ok(w.mark.startsWith('data:image/svg+xml,'), w.id);
    assert.deepEqual(Buffer.from(decodeURIComponent(w.mark.slice('data:image/svg+xml,'.length)), 'utf8'), bytes, w.id);
  }
});
