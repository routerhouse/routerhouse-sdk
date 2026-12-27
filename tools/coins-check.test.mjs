// The reading part of tools/coins-check.mjs without a network. The live read runs in CI ("live" job) and before a publish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { abiText, coinsIn, differs, metadataAddress, readEvm } from './coins-check.mjs';
import { DEFAULT_TOKENS, resolveToken } from '../packages/sdk/dist/index.js';

const OLD = '0xceeb06009b870430ac2872e3ba875ab6a9ab6699'; // calls itself "Wrapped Ether" on Elysium
const enc = (s) => '0x' + '20'.padStart(64, '0') + s.length.toString(16).padStart(64, '0') + Buffer.from(s).toString('hex').padEnd(64, '0');

test('WHYPE and USDC on Kinetiq Elysium are the real contracts, and the wrong one is in no list', () => {
  assert.equal(resolveToken(99901, 'whype').address, '0xba876237b0f021a6c6d852d6c26e107997cc5e81');
  assert.equal(resolveToken(99901, 'USDC').address, '0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65');
  assert.ok(!JSON.stringify(DEFAULT_TOKENS).toLowerCase().includes(OLD));
});

test('a contract with another symbol, other decimals or no code is reported', async () => {
  const answer = (sym, name, dec, code = '0x60') => async (_u, o) => { const b = JSON.parse(o.body); const d = b.params[0].data; return new Response(JSON.stringify({ result: b.method === 'eth_getCode' ? code : d === '0x95d89b41' ? enc(sym) : d === '0x06fdde03' ? enc(name) : '0x' + dec.toString(16).padStart(64, '0') })); };
  const want = { address: OLD, symbol: 'WHYPE', decimals: 18 };
  assert.match(differs(want, await readEvm(99901, OLD, answer('WETH', 'Wrapped Ether', 18))), /calls it "WETH" \(Wrapped Ether\)/);
  assert.match(differs(want, await readEvm(99901, OLD, answer('WHYPE', 'x', 6))), /6 decimals, we say 18/);
  assert.match(differs(want, await readEvm(99901, OLD, answer('WHYPE', 'x', 18, '0x'))), /no such contract/);
  assert.equal(differs(want, await readEvm(99901, OLD, answer('WHYPE', 'Wrapped HYPE', 18))), null);
});

test('bytes32 symbols, the metadata address of a Solana coin, and coins written in examples are read', () => {
  assert.equal(abiText('0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0')), 'MKR');
  assert.equal(metadataAddress('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), '5x38Kp4hvdomTCnCrAny4UtMUt5rQBdB6px2K1Ui45Wq');
  assert.deepEqual(coinsIn(`USDC: ['${OLD}', 6]; { address: '${OLD}', symbol: 'X', decimals: 18 }; buy: '${OLD}', amount: 1n, symbol: 'Y', decimals: 8`).map((c) => c.symbol + c.decimals).sort(), ['USDC6', 'X18', 'Y8']);
});

test('the wrong address stands only where it is named as wrong', () => {
  const files = execFileSync('git', ['grep', '-ilI', OLD], { encoding: 'utf8' }).trim().split('\n').filter((f) => !/CHANGELOG\.md$|^tools\/coins-check\.test\.mjs$/.test(f));
  assert.deepEqual(files, []);
});
