// The Token box demo page: the real <routerhouse-token> element at the width the window gives it, a token picker (live search,
// recent and common tokens, ?chain=&token= deep links), width presets that resize a real frame, and a closed drawer with the tag
// to copy. The chain comes from the header's chain switch, which lists the live /v1/chains. Every figure is read live.
// The element: this repo's build when the demos site serves one (../demo-kit/token), else the hosted file the snippet shows.
const SRC = 'https://routerhouse.xyz/sdk/0.4.0/routerhouse-token.js';
const LOCAL = '../demo-kit/token/routerhouse-token.js';
const load = (u) => import(/* @vite-ignore */ u);
load(LOCAL).catch(() => load(SRC)).catch(() => {});
import { shell, h, put, tokenMark, toast, onChain, setChain } from '../demo-kit/ui.js';
import { api, tokensOf, chainOf, isStable, short } from '../demo-kit/core.js';

const app = shell({ id: 'token-box', compact: true, showChain: true, wallet: false });
const $ = (s, r = document) => r.querySelector(s);
const box = $('#box'); const frame = $('[data-frame]'); const Q = new URLSearchParams(location.search);
const KEY = 'rh-tb-recent';
const DEFAULT = { 8453: '0x940181a94A35A4569E4529A3CDfB74e38FD98631', 56: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82' };
const slug = (c) => c.key; const cid = (c) => (c.family === 'solana' ? 'solana' : c.id);
const recents = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]').filter((r) => r?.chain && r?.address).slice(0, 12); } catch { return []; } };
const remember = (c, address, symbol) => { try { const next = [{ chain: slug(c), address, symbol }, ...recents().filter((r) => !(r.chain === slug(c) && r.address.toLowerCase() === address.toLowerCase()))].slice(0, 12); localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage off: no recents */ } };
const valid = (c, a) => (c.family === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) : /^0x[0-9a-fA-F]{40}$/.test(a));

// ---- the token on show ----
let current = { chain: null, address: null };
function show(c, address, symbol) {
  current = { chain: c, address };
  // only a real change: the box starts all its requests again when chain or token is set, also to the same value (the first token took over 3 s)
  for (const [k, v] of [['chain', slug(c)], ['token', address]]) if (box.getAttribute(k) !== v) box.setAttribute(k, v);
  const u = new URL(location.href); u.searchParams.set('chain', slug(c)); u.searchParams.set('token', address); history.replaceState(null, '', u);
  if (symbol) remember(c, address, symbol);
  paintRecent(); code();
}
box.addEventListener('routerhouse:token', (e) => { const t = e.detail; if (t?.symbol && current.chain) { remember(current.chain, current.address, t.symbol); paintRecent(); } });
const commonOf = (c) => {
  const first = DEFAULT[c.id]; const list = tokensOf(c.id).filter((t) => !t.native && !isStable(t) && !/^W?ETH$/.test(t.symbol)).slice(0, 4).map((t) => ({ chain: slug(c), address: t.id, symbol: t.symbol }));
  return [...(first ? [{ chain: slug(c), address: first, symbol: first === DEFAULT[8453] ? 'AERO' : 'CAKE' }] : []), ...list];
};
function startToken(c) {
  const q = Q.get('token'); if (q && chainOf(Q.get('chain'))?.id === c.id && valid(c, q)) return q;
  return recents().find((r) => r.chain === slug(c))?.address ?? commonOf(c)[0]?.address ?? null;
}

// ---- recent and common chips ----
function paintRecent() {
  const c = current.chain ?? app.chain(); const mine = recents().filter((r) => r.chain === slug(c));
  const seen = new Set(); const rows = [...mine, ...commonOf(c)].filter((r) => { const k = r.address.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
  put($('[data-recent]'), rows.map((r) => h('button', { type: 'button', 'aria-current': String(current.address?.toLowerCase() === r.address.toLowerCase()), onclick: () => show(c, r.address, r.symbol) }, r.symbol)));
}

// ---- search ----
const input = $('#tb-q'); const list = $('#tb-list'); let seq = 0; let timer; let opts = [];
const closeList = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
const money = (n) => (n == null ? '' : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`);
function open(rows, note) {
  opts = rows; put(list, rows.length ? rows.map((r, i) => h('li', { role: 'presentation' }, h('button', { type: 'button', role: 'option', id: `tb-o${i}`, class: 'tb-opt', 'aria-selected': 'false', onclick: () => pick(r) },
    tokenMark(r.mark ? { mark: r.mark } : null, 24), h('b', {}, r.symbol), h('span', { class: 'muted' }, r.name ?? ''), h('span', { class: 'sp' }), h('span', { class: 'mono muted' }, r.liq ? `${money(r.liq)} pool` : short(r.address)), r.test ? h('span', { class: 'chip' }, 'Test token') : null))) : [h('li', { class: 'tb-note', role: 'presentation' }, note ?? 'Nothing found.')]);
  list.hidden = false; input.setAttribute('aria-expanded', 'true');
}
function pick(r) { closeList(); input.value = ''; show(app.chain(), r.address, r.symbol); }
async function search(text) {
  const c = app.chain(); const q = text.trim(); const my = ++seq;
  if (q.length < 2) { closeList(); return; }
  if (valid(c, q)) { open([{ address: q, symbol: short(q), name: 'Open this address' }]); return; }
  open([], 'Searching…');
  try {
    const r = await api(`/v1/tokens/search?chainId=${cid(c)}&q=${encodeURIComponent(q)}&limit=8&depth=false`);
    if (my !== seq) return;
    const known = tokensOf(c.id);
    open((r.results ?? []).map((x) => ({ address: x.address, symbol: x.symbol, name: x.name, liq: x.liquidityUsd, test: Boolean(x.testToken), mark: known.find((t) => t.id.toLowerCase() === x.address.toLowerCase())?.mark ?? null })), `No listed token matches "${q}" on ${c.name}. Paste its address to open it.`);
  } catch (e) { if (my === seq) open([], 'Search is not reachable right now. Paste an address to open a token.'); }
}
input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => search(input.value), 250); });
input.addEventListener('keydown', (e) => {
  const sel = [...list.querySelectorAll('[role=option]')]; const i = sel.findIndex((o) => o.getAttribute('aria-selected') === 'true');
  if (e.key === 'Escape') { closeList(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (list.hidden || !sel.length) return; e.preventDefault(); const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + sel.length) % sel.length; sel.forEach((o, k) => o.setAttribute('aria-selected', String(k === n))); input.setAttribute('aria-activedescendant', sel[n].id); sel[n].scrollIntoView({ block: 'nearest' }); }
  if (e.key === 'Enter') { const o = i >= 0 ? opts[i] : opts[0]; if (o && !list.hidden) { e.preventDefault(); pick(o); } }
});
document.addEventListener('click', (e) => { if (!e.target.closest('[data-picker]')) closeList(); });

// ---- chain: the header's switch (the live /v1/chains) ----
onChain((c) => { if (current.chain && c.id === current.chain.id) return; const a = startToken(c); if (a) show(c, a); else { toast(`No token to show on ${c.name} yet. Search for one.`); current = { chain: c, address: null }; paintRecent(); } });

// ---- width presets on a real, resizable frame ----
const PRESET = { phone: 390, tablet: 768, laptop: 1280, wide: null };
const out = $('[data-frame-width]');
const width = () => Math.round(frame.getBoundingClientRect().width);
new ResizeObserver(() => { out.textContent = `${width()} px`; const w = width(); for (const b of document.querySelectorAll('[data-preset]')) { const p = PRESET[b.dataset.preset]; b.setAttribute('aria-pressed', String(p === null ? !frame.style.width : frame.style.width === `${p}px`)); } }).observe(frame);
for (const b of document.querySelectorAll('[data-preset]')) b.addEventListener('click', () => { const p = PRESET[b.dataset.preset]; frame.style.width = p ? `${p}px` : ''; });
if (Number(Q.get('w')) >= 280) frame.style.width = `${Math.round(Number(Q.get('w')))}px`;

// ---- the drawer and the tag ----
const drawer = $('#tb-drawer'); const toggle = $('[data-customise]');
const setDrawer = (v) => { drawer.hidden = !v; toggle.setAttribute('aria-expanded', String(v)); if (v) drawer.querySelector('select')?.focus(); else toggle.focus(); };
toggle.addEventListener('click', () => setDrawer(drawer.hidden));
$('[data-close]').addEventListener('click', () => setDrawer(false));
drawer.addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrawer(false); });
function code() {
  const a = [`chain="${box.getAttribute('chain')}"`, `token="${box.getAttribute('token')}"`];
  const lay = box.getAttribute('layout'); if (lay && lay !== 'card') a.push(`layout="${lay}"`);
  for (const k of ['range', 'referral']) if (box.getAttribute(k)) a.push(`${k}="${box.getAttribute(k)}"`);
  if (box.getAttribute('trades') === 'off') a.push('trades="off"');
  $('#code').textContent = `<script type="module" src="${SRC}"></script>\n<routerhouse-token ${a.join(' ')}></routerhouse-token>`;
}
for (const el of drawer.querySelectorAll('[data-opt]')) el.addEventListener('change', () => {
  const k = el.dataset.opt; const v = el.type === 'checkbox' ? (el.checked ? null : 'off') : el.value;
  if (v) box.setAttribute(k, v); else box.removeAttribute(k); code();
});
$('#copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#code').textContent); toast('Tag copied'); } catch { toast('Select the tag and copy it'); } });

// ---- theme: the box follows the page's Dark, Light or System ----
const root = document.documentElement;
const sync = () => box.setAttribute('theme', root.dataset.theme === 'light' ? 'light' : 'dark');
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); sync();

// ---- start ----
const c0 = app.chain(); const a0 = startToken(c0);
if (a0) show(c0, a0); else { paintRecent(); code(); }
