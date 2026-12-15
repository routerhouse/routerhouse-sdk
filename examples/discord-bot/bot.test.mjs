// node --test. Interactions are signed in the test with a key pair made here (Ed25519, as Discord signs them) and sent
// to the REAL server (server.mjs) with the REAL client (rh.mjs) against a stand-in Discord API and a stand-in
// RouterHouse API on 127.0.0.1. No network, no Discord app, no token.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { verifyInteraction } from './verify.mjs';
import { COMMANDS, CHAINS, TOKENS, parseQuote, quoteMessage, venuesMessage, commandMessage, routesAfterFee, links } from './bot.mjs';
import { createServer } from './server.mjs';
import { client } from './rh.mjs';

const { publicKey, privateKey } = generateKeyPairSync('ed25519'); // a TEST key pair: stands in for Discord's
const PUBLIC_HEX = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
const signed = (body, ts = String(Math.floor(Date.now() / 1000)), key = privateKey) => ({ 'content-type': 'application/json', 'x-signature-timestamp': ts, 'x-signature-ed25519': sign(null, Buffer.from(ts + body), key).toString('hex') });

const QUOTE = { chainId: 8453, outAmount: '143351420', minOutAmount: '142921360', routerFee: { bps: 15 }, route: { venue: 'UNISWAP_V3' },
  fairPrice: { verdict: 'ok', text: 'Within the band of the reference price.' }, safety: { summary: 'reference-token', summaryText: 'A well-known token.' }, tradable: true,
  venues: [{ venue: 'PANCAKESWAP_V3', name: 'PancakeSwap v3', outAmount: '143400000', netOutAmount: '143100000', vsChosenBps: -15 }, { venue: 'UNISWAP_V3', name: 'Uniswap v3', outAmount: '143351420', netOutAmount: '143310000', chosen: true }] };
const VENUES = { venues: [{ id: 'UNISWAP_V3', name: 'Uniswap v3', via: 'fill-router', enabled: true }, { id: 'GULLY_CORE_CL', name: 'Gully Core CL', via: 'gully-core-pools', enabled: true }, { id: 'OFF_VENUE', name: 'Switched Off', via: 'fill-router', enabled: false }, { id: 'T', name: 'Trial', via: 'solana-router', enabled: true, status: 'testing' }, { id: 'O', name: 'Off By Status', via: 'solana-router', status: 'off' }] };
const cmd = (name, options) => ({ type: 2, id: '1', application_id: 'APP1', token: 'itoken', data: { name, options: Object.entries(options).map(([n, value]) => ({ name: n, type: 3, value })) } });

test('verifyInteraction: Ed25519 over timestamp + raw body; anything else is refused', () => {
  const body = JSON.stringify({ type: 1 }); const h = signed(body, '1700000000');
  assert.equal(verifyInteraction(body, h['x-signature-ed25519'], '1700000000', PUBLIC_HEX), true);
  assert.equal(verifyInteraction(Buffer.from(body), h['x-signature-ed25519'], '1700000000', PUBLIC_HEX), true, 'bytes or text');
  assert.equal(verifyInteraction(body + ' ', h['x-signature-ed25519'], '1700000000', PUBLIC_HEX), false, 'changed body');
  assert.equal(verifyInteraction(body, h['x-signature-ed25519'], '1700000001', PUBLIC_HEX), false, 'changed timestamp');
  const other = generateKeyPairSync('ed25519');
  assert.equal(verifyInteraction(body, signed(body, '1700000000', other.privateKey)['x-signature-ed25519'], '1700000000', PUBLIC_HEX), false, 'signed by another key');
  for (const bad of [undefined, '', 'zz', h['x-signature-ed25519'].slice(2)]) assert.equal(verifyInteraction(body, bad, '1700000000', PUBLIC_HEX), false);
  assert.equal(verifyInteraction(body, h['x-signature-ed25519'], '1700000000', 'not-a-key'), false);
  assert.equal(verifyInteraction(body, h['x-signature-ed25519'], undefined, PUBLIC_HEX), false);
});

test('commands: /quote and /venues with a chain choice for every chain; within Discord\'s limits', () => {
  assert.deepEqual(COMMANDS.map((c) => c.name), ['quote', 'venues']);
  for (const c of COMMANDS) {
    assert.match(c.name, /^[a-z]{1,32}$/); assert.ok(c.description.length <= 100);
    assert.deepEqual(c.options[0].choices.map((x) => x.value), Object.keys(CHAINS));
    for (const o of c.options) assert.ok(o.description.length <= 100 && o.required === true);
  }
});

test('quote embed: title, the routes sorted after network fee, the checks, two link buttons', () => {
  const p = parseQuote({ chain: 'base', sell: 'eth', buy: 'usdc', amount: '0.1' });
  assert.deepEqual(routesAfterFee(QUOTE).map((v) => v.name), ['Uniswap v3', 'PancakeSwap v3'], 'PancakeSwap lists more out but less after its network fee');
  const m = quoteMessage(p, QUOTE); const e = m.embeds[0];
  assert.equal(e.title, '0.1 ETH → 143.35142 USDC on Base'); assert.equal(e.description, 'Route: Uniswap v3');
  assert.deepEqual(e.fields[0], { name: 'After network fee (2 routes compared)', value: '✓ Uniswap v3: 143.31 USDC\n• PancakeSwap v3: 143.1 USDC (-15 bps)' });
  assert.deepEqual(e.fields.slice(1).map((f) => [f.name, f.value]), [['At least', '142.92136 USDC'], ['Router fee', '0.15 %'], ['Fair price', 'ok: Within the band of the reference price.'], ['Checks', 'reference-token: A well-known token.']]);
  assert.deepEqual(m.components, [{ type: 1, components: [
    { type: 2, style: 5, label: 'Swap in app', url: `https://app.routerhouse.xyz/embed/swap/?chain=8453&buy=${TOKENS.base.USDC[0]}&lock=buy` },
    { type: 2, style: 5, label: 'Share card', url: `https://api.routerhouse.xyz/s/swap?chain=8453&buy=${TOKENS.base.USDC[0]}` }] }]);
  const no = quoteMessage(p, { ...QUOTE, tradable: false, tradableReason: 'The route is too far from the reference.' });
  assert.deepEqual(no.embeds[0].fields.at(-1), { name: 'No order can be built', value: 'The route is too far from the reference.', inline: false });
});

test('Solana: mints, route legs, one link button (the card link is for EVM token addresses)', () => {
  const p = parseQuote({ chain: 'solana', sell: 'SOL', buy: 'USDC', amount: '0.1' });
  assert.deepEqual([p.chainId, p.input, p.units], ['solana', TOKENS.solana.SOL[0], 10n ** 8n]);
  const m = quoteMessage(p, { outAmount: '5921870', otherAmountThreshold: '5904100', routePlan: [{ venue: 'Raydium CLMM' }, { venue: 'DeepSwap' }], gullyFee: { feeBps: 15 } });
  assert.equal(m.embeds[0].description, 'Route: Raydium CLMM + DeepSwap');
  assert.deepEqual(m.components[0].components.map((b) => b.label), ['Swap in app']);
  assert.equal(links(p).share, null);
  assert.match(parseQuote({ chain: 'mars', sell: 'a', buy: 'b', amount: '1' }).error, /Unknown chain/);
  assert.match(parseQuote({ chain: 'base', sell: 'ETH', buy: 'DOGE', amount: '1' }).error, /Tokens on Base/);
  assert.equal(parseQuote({ chain: 'base', sell: 'ETH', buy: 'USDC', amount: 'lots' }).error, 'That is not an amount.');
});

test('venues embed: only what is routed today; a venue that is off is left out', () => {
  const m = venuesMessage('base', VENUES); const e = m.embeds[0];
  assert.equal(e.title, 'Venues on Base'); assert.match(e.description, /^3 switched on now/);
  assert.deepEqual(e.fields, [{ name: 'Venues (2)', value: '• Uniswap v3\n• Trial (testing)' }, { name: 'Gully Core pools (1)', value: '• Gully Core CL' }]);
  assert.ok(!JSON.stringify(m).includes('Switched Off') && !JSON.stringify(m).includes('Off By Status'));
  assert.match(venuesMessage('anubis' in CHAINS ? 'anubis' : 'base', { venues: [] }).embeds[0].description, /No venue is routed/);
});

test('refusals in plain words; unknown commands get a hint', async () => {
  const busy = { quote: async () => { throw Object.assign(new Error('busy'), { code: 'BUSY', status: 503, retryAfter: 3 }); } };
  assert.equal((await commandMessage(cmd('quote', { chain: 'base', sell: 'ETH', buy: 'USDC', amount: '1' }), busy)).content, 'RouterHouse is busy right now. Try again in 3 s.');
  const none = { quote: async () => { throw Object.assign(new Error('x'), { code: 'NO_ROUTE', status: 404 }); } };
  assert.equal((await commandMessage(cmd('quote', { chain: 'elysium', sell: 'HYPE', buy: 'USDC', amount: '1' }), none)).content, 'No route for this pair right now.');
  assert.equal((await commandMessage(cmd('nope', {}), {})).content, 'Commands: /quote and /venues.');
});

test('the bot holds no key and signs nothing: no signing code, no key material in the source', () => {
  for (const f of ['bot.mjs', 'server.mjs', 'rh.mjs', 'verify.mjs']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /privateKey|PRIVATE_KEY|mnemonic|signTransaction|sendTransaction|sendRawTransaction|secretKey|\/v1\/order/i, f);
  }
});

// ---- signed interactions through the real server ---------------------------------------------------------------------
const listen = (srv) => new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
const readBody = async (req) => { let raw = ''; for await (const c of req) raw += c; return raw; };

test('end to end: signed PING, /quote and /venues answered through the interaction webhook; bad signatures get 401', async () => {
  const rhSeen = [];
  const rhApi = await listen(http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); rhSeen.push(u.pathname + u.search);
    res.setHeader('content-type', 'application/json');
    if (u.pathname === '/v1/quote') return res.end(JSON.stringify(QUOTE));
    if (u.pathname === '/v1/chains/4663/venues') return res.end(JSON.stringify(VENUES));
    res.writeHead(404); res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'x' } }));
  }));
  const followUps = [];
  const discord = await listen(http.createServer(async (req, res) => {
    followUps.push({ method: req.method, url: req.url, auth: req.headers.authorization ?? null, body: JSON.parse(await readBody(req)) });
    res.setHeader('content-type', 'application/json'); res.end('{}');
  }));
  const done = []; let wake = () => {};
  const logs = [];
  const srv = await listen(createServer({ publicKey: PUBLIC_HEX, appId: 'APP1', rh: client({ baseUrl: `http://127.0.0.1:${rhApi.address().port}`, apiKey: '' }), discordApi: `http://127.0.0.1:${discord.address().port}`, log: (m) => logs.push(m), onDone: (it) => { done.push(it); wake(); } }));
  const url = `http://127.0.0.1:${srv.address().port}/interactions`;
  const post = (body, headers) => fetch(url, { method: 'POST', headers, body });
  const finished = (n) => new Promise((ok) => { const chk = () => (done.length >= n ? ok() : (wake = chk)); chk(); });
  try {
    // 1. PING, as Discord sends when you save the Interactions Endpoint URL
    const ping = JSON.stringify({ type: 1 });
    const r1 = await post(ping, signed(ping));
    assert.deepEqual([r1.status, await r1.json()], [200, { type: 1 }]);
    // 2. the checks Discord runs on purpose: a wrong signature, a tampered body, missing headers -> 401, nothing else happens
    const other = generateKeyPairSync('ed25519');
    assert.equal((await post(ping, signed(ping, undefined, other.privateKey))).status, 401);
    assert.equal((await post(JSON.stringify({ type: 2 }), signed(ping))).status, 401);
    assert.equal((await post(ping, { 'content-type': 'application/json' })).status, 401);
    assert.equal(followUps.length + rhSeen.length, 0);
    // 3. /quote: "thinking" at once, then the embed through the interaction's own webhook
    const q = JSON.stringify(cmd('quote', { chain: 'base', sell: 'ETH', buy: 'USDC', amount: '0.1' }));
    const r3 = await post(q, signed(q));
    assert.deepEqual([r3.status, await r3.json()], [200, { type: 5 }]);
    await finished(1);
    assert.deepEqual([followUps[0].method, followUps[0].url, followUps[0].auth], ['PATCH', '/webhooks/APP1/itoken/messages/@original', null], 'no bot token is needed or sent');
    assert.equal(followUps[0].body.embeds[0].title, '0.1 ETH → 143.35142 USDC on Base');
    assert.match(followUps[0].body.embeds[0].fields[0].value, /^✓ Uniswap v3: 143\.31 USDC\n• PancakeSwap v3/);
    assert.deepEqual(followUps[0].body.components[0].components.map((b) => [b.style, b.label]), [[5, 'Swap in app'], [5, 'Share card']]);
    assert.deepEqual(followUps[0].body.allowed_mentions, { parse: [] });
    assert.equal(rhSeen[0], `/v1/quote?chainId=8453&inputToken=${TOKENS.base.ETH[0]}&outputToken=${TOKENS.base.USDC[0]}&amount=100000000000000000`);
    // 4. /venues
    const v = JSON.stringify(cmd('venues', { chain: 'robinhood' }));
    assert.deepEqual(await (await post(v, signed(v))).json(), { type: 5 });
    await finished(2);
    assert.equal(followUps[1].body.embeds[0].title, 'Venues on Robinhood Chain');
    assert.equal(rhSeen[1], '/v1/chains/4663/venues');
    // 5. other paths
    assert.equal((await fetch(url.replace('/interactions', '/healthz'))).status, 200);
    assert.equal((await fetch(url.replace('/interactions', '/x'))).status, 404);
    assert.deepEqual(logs, []);
  } finally { for (const s of [srv, discord, rhApi]) { s.close(); s.closeAllConnections?.(); } }
});
