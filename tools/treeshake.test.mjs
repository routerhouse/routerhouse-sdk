// Tree-shaking and module-format checks on the built SDK (npm run build first). A bundler that imports one function
// from @routerhouse/sdk must not pull the rest; the wallet adapters (viem, ethers, Solana) live behind their own subpaths
// and never reach a bundle that does not import them; every subpath loads in ESM and CommonJS and shares one error class.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const sdk = fileURLToPath(new URL('../packages/sdk/dist/', import.meta.url));
async function bundle(code) {
  const r = await build({ stdin: { contents: code, resolveDir: sdk, loader: 'js' }, bundle: true, minify: true, write: false, format: 'esm', platform: 'browser', treeShaking: true, logLevel: 'silent' });
  return r.outputFiles[0].text;
}

test('importing one function keeps the bundle small (sideEffects: false works)', async () => {
  const only = await bundle("import { verifyWebhook } from './index.js'; console.log(verifyWebhook);");
  assert.ok(only.length < 3000, `verifyWebhook alone bundles to ${only.length} bytes`);
  assert.ok(!only.includes('api.routerhouse.xyz'), 'the API client is not pulled in by verifyWebhook');
});

test('the client does not pull the wallet adapters; each adapter stays in its subpath', async () => {
  const client = await bundle("import { RouterHouse } from './index.js'; console.log(new RouterHouse());");
  for (const s of ['signAndSendTransaction', 'executeOrderWithViem', 'executeOrderWithEthers', 'wallet_switchEthereumChain']) assert.ok(!client.includes(s), `RouterHouse alone bundles ${s}`);
  const sol = await bundle("import { executeSolanaOrder } from './solana.js'; console.log(executeSolanaOrder);");
  assert.ok(sol.includes('signAndSendTransaction') && !sol.includes('wallet_sendCalls'), 'the Solana adapter carries no EVM wallet code');
});

test('every subpath loads in ESM and CommonJS, with one shared error class per format', async () => {
  const req = createRequire(import.meta.url);
  for (const sub of ['index', 'viem', 'ethers', 'solana']) {
    const esm = await import(`../packages/sdk/dist/${sub}.js`);
    const cjs = req(`../packages/sdk/dist/${sub}.cjs`);
    assert.deepEqual(Object.keys(cjs).sort(), Object.keys(esm).sort(), `${sub}: ESM and CJS export the same names`);
  }
  const esmIndex = await import('../packages/sdk/dist/index.js');
  const esmViem = await import('../packages/sdk/dist/viem.js');
  await assert.rejects(esmViem.viemSender({ account: { address: '0x1', type: 'local' }, getChainId: async () => 1, request: async () => null, sendTransaction: async () => '0x' }).sendTransaction({ to: '0x2', data: '0x', value: 0n, chainId: 8453, account: '0x1' }), (e) => e instanceof esmIndex.RouterHouseError);
  const cjsIndex = req('../packages/sdk/dist/index.cjs');
  const cjsViem = req('../packages/sdk/dist/viem.cjs');
  await assert.rejects(cjsViem.viemSender({ account: { address: '0x1', type: 'local' }, getChainId: async () => 1, request: async () => null, sendTransaction: async () => '0x' }).sendTransaction({ to: '0x2', data: '0x', value: 0n, chainId: 8453, account: '0x1' }), (e) => e instanceof cjsIndex.RouterHouseError);
});
