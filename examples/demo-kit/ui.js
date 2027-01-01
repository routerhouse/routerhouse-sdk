// RouterHouse demo kit, the shared screen parts: top bar, wallet and token pickers, the venue table, the checks,
// the fee lines and the review sheet every demo opens before a swap is signed.
// Plain DOM. API and wallet strings always go in as text nodes, never as markup.
import { CHAINS, servedChains, KIT, REPO, chainOf, tokensOf, tokenByAddress, fmt, pct, short, txUrl, accountUrl, shareLink, toDemoError, liveChains, onOffline, rh } from './core.js';
import { discover, listWallets, connect, disconnect, connection, onWallets, send } from './wallet.js';
import { DEMOS } from './demos.js';
import { ICON_PATHS } from './icons.js';
import { menus } from './chrome/menus.js'; // the header's menus: the same file as on every RouterHouse site
import { HIGH_IMPACT_BPS } from './impact.js';

// ---------- DOM ----------
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false && c !== '') e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
/** replaceChildren that skips null, false and '' (the native one would print "null"). */
export const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
// Icons: Lucide (ISC licence, lucide.dev), the paths of the icons these pages use.
const P = ICON_PATHS;
const NS = 'http://www.w3.org/2000/svg';
export function icon(name, size = 16) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  for (const part of (P[name] ?? '').split('|')) {
    let el;
    if (part[0] === 'c' && /^c[\d.,]+$/.test(part)) { const [cx, cy, r] = part.slice(1).split(','); el = document.createElementNS(NS, 'circle'); el.setAttribute('cx', cx); el.setAttribute('cy', cy); el.setAttribute('r', r); }
    else if (part[0] === 'r' && /^r[\d.,]+$/.test(part)) { const [x, y, w, hh, rx] = part.slice(1).split(','); el = document.createElementNS(NS, 'rect'); el.setAttribute('x', x); el.setAttribute('y', y); el.setAttribute('width', w); el.setAttribute('height', hh); el.setAttribute('rx', rx); }
    else { el = document.createElementNS(NS, 'path'); el.setAttribute('d', part); }
    s.append(el);
  }
  return s;
}
export function mark(size = 28) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'rh-mark');
  const g = document.createElementNS(NS, 'g'); g.setAttribute('fill', 'none'); g.setAttribute('stroke', 'currentColor'); g.setAttribute('stroke-linecap', 'round'); g.setAttribute('stroke-linejoin', 'round');
  for (const [d, w] of [['M10 29 32 11l22 18', 6], ['M15 52l17-21 17 21M32 52V31', 4]]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('stroke-width', w); g.append(p); }
  s.append(g);
  for (const [cx, cy, r, f] of [[15, 52, 5, 'currentColor'], [32, 52, 5, 'currentColor'], [49, 52, 5, 'currentColor'], [32, 31, 6.5, 'var(--rh-accent)']]) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); c.setAttribute('fill', f); s.append(c); }
  return s;
}
export const img = (src, size = 20, alt = '') => h('img', { src, width: size, height: size, alt, class: 'im', loading: 'lazy', decoding: 'async' });
// an unknown token shows the RouterHouse kit mark (owner rule 2026-12-13), never an empty circle or a letter
export const tokenMark = (t, size = 24) => (t?.mark ? img(t.mark, size) : h('span', { class: 'kitmark', 'data-kit-mark': '', 'aria-hidden': 'true' }, mark(size)));
export const chainMark = (c, size = 20) => img(`${KIT}marks/chains/${c.mark}`, size);
const VENUE_MARK = [[/uniswap/i, 'uniswap.svg'], [/pancake/i, 'pancakeswap.svg'], [/aerodrome|slipstream/i, 'aerodrome.png'], [/ramses/i, 'ramses.png'], [/gully/i, 'gully-core.svg'], [/peddle/i, 'peddleswap.png'], [/elyspump/i, 'elyspump.svg'], [/deep/i, 'deep.png'], [/raydium/i, 'raydium.png'], [/meteora/i, 'meteora.svg']];
export const venueMark = (name, size = 16) => img(`${KIT}marks/venues/${(VENUE_MARK.find(([re]) => re.test(name)) ?? [0, 'venue.svg'])[1]}`, size);

// ---------- theme, toast, dialog ----------
const root = document.documentElement;
const qs = new URLSearchParams(location.search);
// Theme (same rule as every RouterHouse host): Dark, Light or System; no saved choice = Dark whatever the OS says;
// System follows the OS. ?theme=light|dark|system overrides for one visit (shots, links).
const THEME_KEY = 'rh-demo-theme';
const osLight = matchMedia('(prefers-color-scheme: light)');
const themePref = () => { const q = qs.get('theme'); if (['dark', 'light', 'system'].includes(q)) return q; const v = localStorage.getItem(THEME_KEY); return ['dark', 'light', 'system'].includes(v) ? v : 'dark'; };
const applyTheme = (pref) => { root.dataset.themePref = pref; root.dataset.theme = pref === 'system' ? (osLight.matches ? 'light' : 'dark') : pref; };
applyTheme(themePref());
osLight.addEventListener('change', () => { if (root.dataset.themePref === 'system') applyTheme('system'); });
export function toast(text, kind = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = h('div', { id: 'toasts', class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast ${kind}` }, icon(kind === 'bad' ? 'alert' : kind === 'ok' ? 'check' : 'info'), h('span', {}, text));
  box.append(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), 6000);
}
/**
 * A dialog: centred on wide screens, a bottom sheet (as tall as its content) on phones. ONE at a time: opening a sheet
 * closes the one already open, so two never stack. The page header stays above the scrim: a tap on it closes the
 * sheet and reaches the header control under the finger.
 */
export function sheet(title, body, { wide = false } = {}) {
  for (const open of document.querySelectorAll('dialog.sheet[open]')) open.close();
  const d = h('dialog', { class: `sheet${wide ? ' wide' : ''}`, 'aria-label': title });
  const close = () => { d.close(); };
  d.append(h('div', { class: 'sheet-h' }, h('h2', {}, title), h('button', { class: 'ib', type: 'button', 'aria-label': 'Close', onclick: close }, icon('x', 20))), h('div', { class: 'sheet-b' }, body));
  d.addEventListener('close', () => { d.remove(); document.body.classList.toggle('has-sheet', Boolean(document.querySelector('dialog.sheet[open]'))); });
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect(); const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (inside) return;
    close();
    const tops = [document.querySelector('header.rh-top'), document.querySelector('.dbar')].filter(Boolean);
    const top = tops.find((t) => { const b = t.getBoundingClientRect(); return e.clientY >= b.top && e.clientY <= b.bottom; });
    if (top) { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('button,a'); if (t && top.contains(t)) t.click(); }
  });
  document.body.append(d); d.showModal(); document.body.classList.add('has-sheet');
  return { el: d, close };
}
export async function copy(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label, 'ok'); } catch { toast('Could not copy. Select the text and copy it by hand.', 'bad'); }
}

// ---------- app shell ----------
const state = { chain: null, subs: new Set() };
export const onChain = (f) => { state.subs.add(f); return () => state.subs.delete(f); };
export const currentChain = () => state.chain;
export function setChain(id) {
  const c = chainOf(id); if (!c || c === state.chain) return;
  state.chain = c; const u = new URL(location.href); u.searchParams.set('chain', c.key); history.replaceState(null, '', u);
  state.subs.forEach((f) => f(c));
}
const THEMES = ['dark', 'light', 'system'];
const THEME_NAME = { dark: 'Dark', light: 'Light', system: 'System' };
/**
 * The shell of every demo. The site header and footer are in the page's HTML already (demo-kit/chrome, the same source as every
 * RouterHouse site); this wires their menus, theme buttons and API line, and draws the demo's own bar under the header (demo
 * switcher, chain, wallet) and the "API not reachable" notice. `demo` = { id (or name + folder + run), chains?, wallet?, home? }.
 */
export function shell(demo) {
  discover();
  demo = { ...(DEMOS.find((d) => d.id === demo.id) ?? {}), ...demo };
  const home = demo.home ?? '../';
  const wanted = (c) => !demo.chains || demo.chains.includes(c.id);
  const offered = CHAINS.filter((c) => wanted(c) && !c.liveOnly); // until the live /v1/chains answers; then exactly its list (checkApi)
  state.chain = offered.find((c) => c.key === qs.get('chain')) ?? offered[0];
  const chainBtn = h('button', { class: 'hb chainb', type: 'button', 'aria-haspopup': 'dialog', onclick: () => pickChain(offered) });
  const walletBtn = h('button', { class: 'hb', type: 'button', onclick: () => walletSheet(state.chain.family) });
  const paint = () => {
    put(chainBtn, chainMark(state.chain, 20), h('span', { class: 'hide-s' }, state.chain.name), icon('down', 14));
    chainBtn.setAttribute('aria-label', `Chain: ${state.chain.name}. Change`);
    const c = connection(state.chain.family);
    put(walletBtn, c?.icon ? img(c.icon, 20) : icon('wallet'), h('span', {}, c ? short(c.address) : 'Connect'));
    walletBtn.classList.toggle('p', !c);
    walletBtn.setAttribute('aria-label', c ? `Wallet ${short(c.address)}` : 'Connect wallet');
  };
  onChain(paint); onWallets(paint); paint();
  const themeBtns = [...document.querySelectorAll('[data-rh-theme]')];
  const paintTheme = () => { const p = root.dataset.themePref, next = THEMES[(THEMES.indexOf(p) + 1) % 3]; for (const b of themeBtns) b.setAttribute('aria-label', `Theme: ${THEME_NAME[p].toLowerCase()}. Switch to ${THEME_NAME[next].toLowerCase()}`); for (const t of document.querySelectorAll('[data-rh-theme-t]')) t.textContent = `Theme: ${THEME_NAME[p]}`; };
  for (const b of themeBtns) b.addEventListener('click', () => { const next = THEMES[(THEMES.indexOf(root.dataset.themePref) + 1) % 3]; localStorage.setItem(THEME_KEY, next); applyTheme(next); paintTheme(); });
  paintTheme(); menus();
  const switchBtn = h('button', { class: 'hb sw', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `Demo: ${demo.name}. Switch demo`, onclick: () => pickDemo(demo, home) }, icon(demo.icon ?? 'grid', 18), h('span', {}, demo.name), icon('down', 14));
  const bar = h('nav', { class: 'dbar', 'aria-label': 'This demo' }, h('div', { class: 'dbar-in' }, switchBtn, h('span', { class: 'sp' }), offered.length > 1 || demo.showChain ? chainBtn : null, demo.wallet === false ? null : walletBtn));
  const down = h('div', { class: 'apidown', hidden: true, role: 'alert' }, icon('alert', 20), h('span', {}, h('b', {}, 'API not reachable. '), 'The RouterHouse servers do not answer right now. Live quotes come back by themselves; until then a quote is shown only where one was recorded, and it is labelled Recorded.'), h('button', { class: 'btn s', type: 'button', onclick: () => checkApi(true) }, icon('refresh'), 'Try again'));
  // the page's own HTML holds an empty bar of the same size (the build puts it there; the gallery has none), so nothing moves
  // when the real one replaces it
  const ph = document.querySelector('.dbar[data-ph]');
  if (ph) ph.replaceWith(bar); else if (!demo.gallery) document.querySelector('main')?.before(bar);
  document.body.prepend(down);
  // the footer: its groups fold on phones, "All links" closes on Escape and outside, one line says whether the API is up
  const foot = document.querySelector('[data-chrome="footer"]'); const small = matchMedia('(max-width: 767px)');
  const fold = () => foot?.querySelectorAll('.ft-g').forEach((d) => { d.open = !small.matches; });
  fold(); small.addEventListener?.('change', fold);
  const all = foot?.querySelector('.ft-all');
  if (all) { document.addEventListener('pointerdown', (e) => { if (all.open && !all.contains(e.target)) all.open = false; }); all.addEventListener('keydown', (e) => { if (e.key === 'Escape' && all.open) { all.open = false; all.querySelector('summary').focus(); } }); }
  const upLine = foot?.querySelector('[data-ra-now]'), upText = foot?.querySelector('[data-now="up"]');
  let uptime = null, isDown = false;
  const paintUp = () => { if (!upLine) return; upLine.classList.toggle('down', isDown); upText.textContent = isDown ? 'RouterHouse API not reachable' : uptime != null ? `API up ${(uptime * 100).toFixed(2)}% over 7 days` : 'RouterHouse API answering'; };
  const readUptime = () => fetch('https://api.routerhouse.xyz/v1/public/proof').then((r) => (r.ok ? r.json() : null)).then((j) => { uptime = j?.status?.apiUptime7d ?? null; paintUp(); }).catch(() => {});
  if (foot && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); readUptime(); } }, { rootMargin: '400px 0px' }); io.observe(foot.firstElementChild); } else if (foot) readUptime();
  // every demo ends with what its template includes and the code to start from (a page can place its own #inc)
  if (demo.compact) document.body.classList.add('tool');
  else {
    if (demo.folder && !document.getElementById('inc')) { const inc = h('div', { class: 'wrap incwrap' }, includesPanel(demo, demo.snippet)); if (foot) foot.before(inc); else document.body.append(inc); }
  }
  // the page shows once the shell is drawn (this line runs after it) and the kit fonts are in, at most 2.5 s: late
  // module content and a font landing after first paint never move a shown page (boot.js asked for the fonts early)
  Promise.race([window.rhFonts ?? document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 2500))]).then(() => document.body.classList.add('rh-ready'));
  let timer;
  const setDown = (v) => { isDown = v; paintUp(); down.hidden = !v; document.body.classList.toggle('is-offline', v); clearTimeout(timer); if (v) timer = setTimeout(() => checkApi(true), 15000); };
  async function checkApi(force) {
    const list = await liveChains(force);
    setDown(!list);
    if (list?.length) { const next = servedChains(list).filter(wanted); if (next.length) { offered.splice(0, offered.length, ...next); if (!offered.includes(state.chain)) setChain(offered[0].id); chainBtn.hidden = false; paint(); } }
    if (list && force) state.subs.forEach((f) => f(state.chain));
    return Boolean(list);
  }
  onOffline.add(() => { if (down.hidden) setDown(true); });
  checkApi(false);
  return { chain: () => state.chain, demo, apiDown: setDown };
}
function pickChain(offered) {
  const s = sheet('Chain', h('ul', { class: 'pick' }, offered.map((c) => h('li', {}, h('button', { type: 'button', class: c === state.chain ? 'on' : '', onclick: () => { setChain(c.id); s.close(); } }, chainMark(c, 24), h('span', {}, c.name), c.family === 'solana' ? h('span', { class: 'muted' }, 'demo fee 0.10 %') : null, c === state.chain ? icon('check') : null)))));
}
function pickDemo(cur, home) {
  sheet('Demos', h('ul', { class: 'pick demos' }, DEMOS.map((d) => h('li', {}, h('a', { href: `${home}${d.id}/`, class: d.id === cur.id ? 'on' : '', 'aria-current': d.id === cur.id ? 'page' : null }, icon(d.icon, 20), h('span', {}, d.name, h('small', {}, d.stack)), d.id === cur.id ? icon('check') : icon('arrow')))),
    h('li', {}, h('a', { href: home }, icon('grid', 20), h('span', {}, 'All demos', h('small', {}, 'The gallery')), icon('arrow')))));
}
export function templateLines(demo) { return `git clone ${REPO}.git\ncd routerhouse-sdk/examples/${demo.folder}\n${demo.run}`; }
/**
 * A picker instead of a native <select>: `btn` is a <button>; a press opens a sheet with the options (searchable when
 * there are many). The button keeps `.value` and fires 'change', so the rest of the page reads it like a select.
 * options: [{ value, label, mark? }]
 */
export function choice(btn, options, title, value) {
  btn.type = 'button'; btn.classList.add('choice'); btn.setAttribute('aria-haspopup', 'dialog');
  const set = (v, fire) => { const o = options.find((x) => x.value === v) ?? options[0]; btn.value = o?.value ?? ''; put(btn, o?.mark?.() ?? null, h('span', {}, o?.label ?? ''), icon('down', 14)); btn.setAttribute('aria-label', `${title}: ${o?.label ?? ''}. Change`); if (fire) btn.dispatchEvent(new Event('change')); };
  btn.onclick = () => {
    const list = h('ul', { class: 'pick' });
    const inp = options.length > 6 ? h('input', { class: 'inp search', type: 'search', placeholder: 'Search', 'aria-label': `Search: ${title}`, autocomplete: 'off' }) : null;
    const paint = () => { const f = inp?.value.trim().toLowerCase() ?? ''; put(list, options.filter((o) => !f || o.label.toLowerCase().includes(f)).map((o) => h('li', {}, h('button', { type: 'button', class: o.value === btn.value ? 'on' : '', onclick: () => { s.close(); set(o.value, true); } }, o.mark?.() ?? null, h('span', {}, o.label), o.value === btn.value ? icon('check') : null)))); };
    inp?.addEventListener('input', paint);
    const s = sheet(title, h('div', { class: 'stack' }, inp ? h('div', { class: 'searchrow' }, icon('search'), inp) : null, list)); paint();
  };
  set(value ?? options[0]?.value, false);
  return btn;
}

/** A code box with a copy button. */
export function codeBox(text, label = 'Code') {
  return h('div', { class: 'codebox' }, h('div', { class: 'codebox-h' }, h('span', {}, label), h('button', { class: 'btn s g', type: 'button', onclick: () => copy(text, `${label} copied`) }, icon('copy'), 'Copy')), h('pre', { class: 'code', tabindex: '0' }, h('code', {}, text)));
}

/**
 * "Open in <wallet>" for a phone: each wallet's own documented link that opens THIS page (same chain, pair and amount in
 * the query) inside its in-app browser, where the wallet is injected. Marks are each wallet's own file
 * (marks/wallets/SOURCES.md). Rabby documents no link: copy the address instead. No WalletConnect (Reown AppKit is under
 * a custom licence and needs a projectId).
 */
export function phoneWallets(family, url = location.href, chainId = currentChain()?.id) {
  const enc = encodeURIComponent(url); const ref = encodeURIComponent(new URL(url).origin);
  const M = (f) => `${KIT}marks/wallets/${f}`;
  if (family === 'solana') return [
    { id: 'phantom', name: 'Phantom', mark: M('phantom.svg'), href: `https://phantom.com/ul/browse/${enc}?ref=${ref}` },
    { id: 'solflare', name: 'Solflare', mark: M('solflare.svg'), href: `https://solflare.com/ul/v1/browse/${enc}?ref=${ref}` },
    { id: 'backpack', name: 'Backpack', mark: M('backpack.svg'), href: `https://backpack.app/ul/v1/browse/${enc}?ref=${ref}` },
    { id: 'trust', name: 'Trust Wallet', mark: M('trust.svg'), href: `https://link.trustwallet.com/open_url?coin_id=501&url=${enc}` },
  ];
  return [
    { id: 'metamask', name: 'MetaMask', mark: M('metamask.svg'), href: `https://metamask.app.link/dapp/${url.replace(/^https?:\/\//, '')}` },
    { id: 'coinbase', name: 'Coinbase Wallet', mark: M('coinbase-wallet.svg'), href: `https://go.cb-w.com/dapp?cb_url=${enc}` },
    { id: 'trust', name: 'Trust Wallet', mark: M('trust.svg'), href: `https://link.trustwallet.com/open_url?coin_id=60&url=${enc}` },
    ...([1, 8453, 4663].includes(chainId) ? [{ id: 'phantom', name: 'Phantom', mark: M('phantom.svg'), href: `https://phantom.com/ul/browse/${enc}?ref=${ref}` }] : []),
    { id: 'rabby', name: 'Rabby', mark: M('rabby.svg'), href: null },
  ];
}
function phoneBlock(family, lead) {
  const msg = h('p', { class: 'risk', 'aria-live': 'polite' });
  return h('div', { class: 'stack phonew' }, h('h3', {}, lead),
    h('ul', { class: 'pick pw' }, phoneWallets(family).map((w) => h('li', {}, w.href
      ? h('a', { href: w.href, rel: 'noopener', 'data-wallet': w.id }, img(w.mark, 28, ''), h('span', {}, `Open in ${w.name}`), icon('ext'))
      : h('button', { type: 'button', 'data-wallet': w.id, onclick: async () => { try { await navigator.clipboard.writeText(location.href); msg.textContent = `Link copied. Open ${w.name}, then its browser, and paste it.`; } catch { msg.textContent = `Open ${w.name}, then its browser, and go to this page.`; } } }, img(w.mark, 28, ''), h('span', {}, `${w.name}: copy this page's link`), icon('copy'))))),
    msg);
}
const isPhone = () => matchMedia('(pointer: coarse)').matches;

/** Wallet picker for one chain family. Resolves with the connection, or null when closed. */
export function walletSheet(family) {
  return new Promise((resolve) => {
    const body = h('div', { class: 'stack' });
    const s = sheet(family === 'solana' ? 'Solana wallet' : 'Wallet', body);
    const paint = () => {
      const c = connection(family); const list = listWallets(family);
      put(body, 
        c ? h('div', { class: 'conn' }, c.icon ? img(c.icon, 24) : icon('wallet', 20), h('span', { class: 'mono' }, short(c.address)), h('span', { class: 'muted' }, c.name), h('span', { class: 'sp' }), h('button', { class: 'btn s', type: 'button', onclick: () => { disconnect(family); } }, 'Disconnect')) : null,
        list.length ? h('ul', { class: 'pick wl' }, list.map((w) => h('li', {}, h('button', { type: 'button', onclick: async () => { try { const r = await connect(family, w.id); s.close(); resolve(r); } catch (e) { toast(toDemoError(e).message, 'bad'); } } }, w.icon ? img(w.icon, 24) : icon('wallet', 20), h('span', {}, w.name), icon('arrow')))))
          : null,
        !list.length || isPhone() ? phoneBlock(family, list.length ? 'Or open this page in your wallet app' : isPhone() ? 'Open this page in your wallet app' : (family === 'solana' ? 'No Solana wallet in this browser. On a phone, open this page in your wallet app' : 'No wallet in this browser. On a phone, open this page in your wallet app')) : null,
        !list.length && !isPhone() ? h('p', { class: 'muted' }, family === 'solana' ? 'On a computer: install Phantom, Solflare or Backpack, then reload this page.' : 'On a computer: install an EIP-6963 wallet (MetaMask, Rabby, Coinbase Wallet and others), then reload this page.') : null,
        h('p', { class: 'risk' }, 'The page asks the wallet for your address only. Every swap opens in the wallet for you to check and sign.'));
    };
    const off = onWallets(paint); paint();
    s.el.addEventListener('close', () => { off(); resolve(connection(family)); });
  });
}

/** Token picker (a bottom sheet on phones): search by name, or paste any EVM token address. Resolves with a token or null. */
export function tokenSheet(chain, { exclude } = {}) {
  return new Promise((resolve) => {
    let done = false; const finish = (t) => { if (!done) { done = true; resolve(t); } };
    const all = tokensOf(chain.id).filter((t) => t.id !== exclude?.id);
    const list = h('ul', { class: 'pick' });
    const msg = h('p', { class: 'risk', 'aria-live': 'polite' });
    const inp = h('input', { class: 'inp search', type: 'search', placeholder: chain.family === 'evm' ? 'Search, or paste a token address' : 'Search', 'aria-label': 'Search tokens', spellcheck: 'false', autocomplete: 'off' });
    const base = chain.family === 'evm' ? 'Any other token on this chain: paste its address. Its name and decimals are read from the API.' : 'The short list for Solana. More tokens come with the token list.';
    const paint = () => {
      const v = inp.value.trim().toLowerCase();
      const rows = all.filter((t) => !v || t.symbol.toLowerCase().includes(v) || t.id.toLowerCase() === v);
      put(list, rows.map((t) => h('li', {}, h('button', { type: 'button', onclick: () => { finish(t); s.close(); } }, tokenMark(t, 28), h('span', {}, t.symbol), h('span', { class: 'muted mono' }, t.native ? 'native coin' : short(t.id))))));
      msg.textContent = rows.length || /^0x[0-9a-f]{40}$/.test(v) ? base : 'No token in the short list matches.';
    };
    inp.addEventListener('input', async () => {
      paint(); const v = inp.value.trim(); if (chain.family !== 'evm' || !/^0x[0-9a-fA-F]{40}$/.test(v)) return;
      msg.textContent = 'Reading the token…';
      try { const t = await tokenByAddress(chain.id, v); if (!t) { msg.textContent = 'The API has no facts for that address on this chain.'; return; } finish(t); s.close(); }
      catch (e) { msg.textContent = toDemoError(e).message; }
    });
    const s = sheet(`Token on ${chain.name}`, h('div', { class: 'stack' }, h('div', { class: 'searchrow' }, icon('search'), inp), list, msg));
    paint();
    s.el.addEventListener('close', () => finish(null));
  });
}

// ---------- quote parts ----------
export const tag = (kind, text) => h('span', { class: `tag ${kind}` }, text);
export const skeleton = (n = 3, cls = '') => h('div', { class: `skel ${cls}`, 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i')));
export const empty = (iconName, title, text) => h('div', { class: 'empty' }, icon(iconName, 24), h('b', {}, title), text ? h('span', {}, text) : null);

/** Every venue the router compared, after the network fee. Solana shows the route it picked, leg by leg. */
export function venueTable(q, { max = 8 } = {}) {
  if (q.family === 'solana') {
    return h('div', { class: 'vt' }, h('div', { class: 'vt-h' }, h('span', {}, 'Route'), h('span', {}, `${q.legs.length} step${q.legs.length === 1 ? '' : 's'}`)),
      h('ol', { class: 'legs' }, q.legs.map((l) => h('li', {}, venueMark(l, 20), h('span', {}, l)))),
      h('p', { class: 'risk' }, 'The Solana router answers with the route it picked. It does not list the venues it scored.'));
  }
  const rows = q.venues.slice(0, max);
  return h('div', { class: 'vt' },
    h('div', { class: 'vt-h' }, h('span', {}, `${q.venues.length} route${q.venues.length === 1 ? '' : 's'} compared`), h('span', {}, 'after network fee')),
    h('div', { class: 'tw' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Venue'), h('th', { class: 'r' }, `You get, ${q.tout.symbol}`), h('th', { class: 'r' }, 'vs the pick'))),
      h('tbody', {}, rows.map((v) => h('tr', { class: v.chosen ? 'on' : '' }, h('td', {}, h('span', { class: 'vn' }, venueMark(v.name, 20), v.name)), h('td', { class: 'r' }, fmt(v.net, q.tout.decimals)), h('td', { class: 'r' }, v.chosen ? tag('ok', 'Picked') : v.vs === null ? '' : pct(v.vs))))))),
    q.rankingText ? h('p', { class: 'risk' }, 'Ranked on what you get after each route\'s network fee, so a venue with a higher raw amount can still rank lower.') : null);
}

/** Fair price, pre-sign checks and stock notes, in the API's own words. Never says "safe". */
export function checks(q) {
  const out = [];
  if (q.fair) {
    const k = q.fair.verdict === 'ok' ? 'ok' : q.fair.verdict === 'warn' ? 'warn' : q.fair.verdict === 'refuse' ? 'bad' : 'mute';
    out.push(h('li', { class: k }, icon(k === 'ok' ? 'shield' : k === 'mute' ? 'info' : 'alert'), h('div', {}, h('b', {}, k === 'ok' ? 'Fair price: within the limit' : k === 'warn' ? 'Fair price: worse than the reference' : k === 'bad' ? 'Fair price: refused' : 'Fair price: no reference'), h('span', {}, q.fair.text))));
  } else {
    out.push(h('li', { class: 'mute' }, icon('info'), h('div', {}, h('b', {}, 'Fair price: not checked'), h('span', {}, q.family === 'solana' ? 'Solana routes carry no independent price check yet. Compare the amount with a price you trust.' : 'This answer carries no independent price check.'))));
  }
  if (q.safety) {
    const s = q.safety.summary; const k = s === 'risk' ? 'bad' : s === 'caution' ? 'warn' : s === 'not-checked' ? 'mute' : 'ok';
    out.push(h('li', { class: k }, icon(k === 'ok' ? 'check' : k === 'mute' ? 'info' : 'alert'), h('div', {}, h('b', {}, s === 'risk' ? 'Token checks: risk found' : s === 'caution' ? 'Token checks: caution' : s === 'not-checked' ? 'Token checks: not run' : s === 'reference-token' ? 'Token checks: well-known token' : 'Token checks: no red flags found'), h('span', {}, q.safety.text), q.safety.risks.slice(0, 3).map((r) => h('span', { class: 'sub' }, r.text)))));
  } else if (q.family === 'solana') {
    out.push(h('li', { class: 'mute' }, icon('info'), h('div', {}, h('b', {}, 'Token checks: not run'), h('span', {}, 'The automatic token checks cover EVM chains today.'))));
  }
  if (q.stock) out.push(h('li', { class: 'warn' }, icon('alert'), h('div', {}, h('b', {}, 'Stock-linked token'), h('span', {}, q.stock))));
  if (q.impactBps >= HIGH_IMPACT_BPS) out.push(h('li', { class: 'bad' }, icon('alert'), h('div', {}, h('b', {}, `High price impact: ${pct(q.impactBps)}`), h('span', {}, 'This trade is large for the pools it goes through, so you get that much less than the market price. Try a smaller amount.'))));
  if (!q.tradable) out.push(h('li', { class: 'bad' }, icon('lock'), h('div', {}, h('b', {}, 'Not tradable right now'), h('span', {}, q.reason ?? 'RouterHouse builds no transaction for this route.'))));
  return h('ul', { class: 'checks' }, out);
}

/** The fee lines of one swap: router fee, RouterHouse's demo fee, network fee. */
export function feeLines(q) {
  const rf = q.routerFee; const df = q.demoFee;
  const row = (k, v, note) => [h('dt', {}, k), h('dd', {}, v, note ? h('small', {}, note) : null)];
  return h('dl', { class: 'kv fees' },
    row('Router fee', rf.amount && rf.bps !== null ? `${pct(rf.bps)} · ${fmt(rf.amount, rf.token.decimals)} ${rf.token.symbol}` : rf.bps === 0 ? 'None on this route' : 'None', rf.amount ? 'RouterHouse, on venues outside Gully Core pools' : rf.note),
    row(df.kind === 'charged' ? `Demo fee ${pct(df.bps)}` : 'Demo fee', df.kind === 'charged' ? `${fmt(df.amount, df.token.decimals)} ${df.token.symbol}` : 'Not charged', df.kind === 'charged' ? `This demo's own integrator fee, to RouterHouse (${short(df.to)})` : df.text),
    q.network ? row('Network fee', `about ${fmt(q.network.amount, q.network.decimals)} ${q.network.symbol}`, 'Paid to the chain from your wallet') : row('Network fee', 'Shown by your wallet', 'Paid to the chain from your wallet'));
}

/** The amounts block: pay, get, at least, price protection. */
export function amounts(q) {
  return h('dl', { class: 'kv' },
    h('dt', {}, 'You pay'), h('dd', {}, `${fmt(q.inAmount, q.tin.decimals)} ${q.tin.symbol}`),
    h('dt', {}, 'You get'), h('dd', { class: 'big' }, `${fmt(q.outAmount, q.tout.decimals)} ${q.tout.symbol}`),
    h('dt', {}, 'At least'), h('dd', {}, `${fmt(q.minOut, q.tout.decimals)} ${q.tout.symbol}`),
    h('dt', {}, 'Price protection'), h('dd', {}, pct(q.slippageBps), q.impactBps !== null ? h('small', {}, `Price impact ${pct(q.impactBps)}`) : null),
    h('dt', {}, 'Route'), h('dd', {}, q.chosen || 'RouterHouse'));
}

/** Where a quote came from: "Live quote", or "Recorded <date>" while the API is unreachable. */
export function srcTag(q, extra = '') {
  if (q.recorded) return tag('warn', `Recorded ${new Date(q.recorded.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`);
  return tag('live', `Live quote${extra}`);
}
/** One line for a recorded quote (the page shows it under the amounts). */
export const recordedNote = (q) => `Recorded quote for ${fmt(q.inAmount, q.tin.decimals)} ${q.tin.symbol}, not a live price. Signing opens again when the API answers.`;

/**
 * The route as a picture: your token on the left, every venue the router scored in the middle (the pick lit, with a
 * moving beam), what you get on the right. Solana shows the steps of the picked route.
 */
export function routeBeams(q) {
  const venues = q.family === 'solana' ? q.legs.map((name) => ({ name, chosen: true })) : q.venues.slice(0, 5);
  const n = Math.max(venues.length, 1); const H = n * 44;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 100 ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'beams'); svg.setAttribute('aria-hidden', 'true');
  venues.forEach((v, i) => {
    const y = i * 44 + 22;
    for (const d of [`M0 ${H / 2} C 12 ${H / 2}, 12 ${y}, 24 ${y}`, `M76 ${y} C 88 ${y}, 88 ${H / 2}, 100 ${H / 2}`]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', v.chosen ? 'bm on' : 'bm'); svg.append(p); }
  });
  const node = (t, amount, lbl) => h('div', { class: 'bnode' }, tokenMark(t, 28), h('b', {}, t.symbol), h('span', { class: 'num' }, amount), h('small', {}, lbl));
  return h('div', { class: 'route', role: 'img', 'aria-label': `Route: ${q.tin.symbol} to ${q.tout.symbol} through ${q.chosen}` },
    node(q.tin, fmt(q.inAmount, q.tin.decimals), 'you pay'),
    h('div', { class: 'bmid', style: `height:${H}px` }, svg, h('ul', {}, venues.map((v) => h('li', { class: v.chosen ? 'on' : '' }, venueMark(v.name, 16), h('span', {}, v.name), v.chosen && q.family !== 'solana' ? tag('ok', 'Picked') : null)))),
    node(q.tout, fmt(q.outAmount, q.tout.decimals), 'you get'));
}

/** The last few quotes of this page, newest first. keep(q) adds one; el is the list to place. */
export function recentQuotes(max = 6) {
  const items = []; const el = h('ol', { class: 'recent', 'aria-label': 'Recent quotes' });
  const paint = () => put(el, items.length ? items.map((q) => h('li', {}, h('span', { class: 'num muted' }, new Date(q.at).toLocaleTimeString('en-GB')), h('span', {}, `${fmt(q.inAmount, q.tin.decimals)} ${q.tin.symbol}`), icon('arrow', 14), h('b', { class: 'num' }, `${fmt(q.outAmount, q.tout.decimals)} ${q.tout.symbol}`), h('span', { class: 'muted rv' }, venueMark(q.chosen, 14), q.chosen), q.recorded ? tag('warn', 'Recorded') : h('span', { class: 'num muted' }, `${q.ms} ms`)))
    : h('li', { class: 'muted' }, 'Quotes you ask for show here.'));
  paint();
  return { el, keep(q) { if (items[0] && items[0].inAmount === q.inAmount && items[0].outAmount === q.outAmount && items[0].tin.id === q.tin.id && items[0].tout.id === q.tout.id) { items[0] = q; } else { items.unshift(q); if (items.length > max) items.pop(); } paint(); } };
}

/** "What this template includes": the points, the start commands and a piece of its code, each with a copy button. */
export function includesPanel(demo, snippet) {
  // two columns when the panel is full width (the words left, the code right); one column in a narrow column
  return h('section', { class: 'panel pb inc', 'aria-label': 'What this template includes' },
    h('div', { class: 'stack inc-a' },
      h('div', { class: 'row' }, icon(demo.icon ?? 'layers', 20), h('h3', {}, 'What this template includes'), h('span', { class: 'sp' }), h('span', { class: 'chip' }, demo.stack)),
      h('p', { class: 'muted' }, demo.what),
      h('ul', { class: 'ticks' }, (demo.points ?? []).map((p) => h('li', {}, icon('check'), h('span', {}, p)))),
      h('a', { class: 'fl', href: `${REPO}/tree/main/examples/${demo.folder}`, target: '_blank', rel: 'noopener' }, icon('code'), 'View the code on GitHub')),
    h('div', { class: 'stack inc-b' },
      snippet ? codeBox(snippet.code, snippet.label) : null,
      codeBox(templateLines(demo), 'Start from this template')));
}

// ---------- review and sign ----------
const sent = [];
/** Swaps sent from this tab (kept for the page's lifetime only). */
export const sentSwaps = () => sent.slice();
const sentSubs = new Set();
/** family -> { address, check, state }: a swap whose wallet did not say if it was sent. Kept when the sheet is closed. */
const unclear = new Map();
export const onSent = (f) => { sentSubs.add(f); return () => sentSubs.delete(f); };

/**
 * The review sheet. `getQuote(taker)` returns a fresh core.quote() for the review (called on open and on Refresh).
 * The swap is only ever sent by the visitor's wallet, after this sheet has shown the amounts, the checks and the fees.
 */
export function review(getQuote, { title = 'Review the swap' } = {}) {
  const body = h('div', { class: 'stack rv' });
  const s = sheet(title, body, { wide: true });
  s.el.classList.add('rvs'); // keeps its place while the quote loads (demo.css)
  let q = null; let busy = false; let closed = false;
  let answer = null; // the button that accepts a lower amount answers through this
  s.el.addEventListener('close', () => { closed = true; answer?.(false); });
  const load = async () => {
    put(body, skeleton(6, 'tall'));
    const fam = currentChain().family; const c = connection(fam);
    try { q = await getQuote(c?.address ?? null); } catch (e) { const d = toDemoError(e); put(body, empty('alert', d.offline ? 'API not reachable' : 'No quote', d.message), h('button', { class: 'btn', type: 'button', onclick: load }, icon('refresh'), 'Try again')); return; }
    if (!closed) { paint(); const u = unclear.get(q.chain.family); if (u) watch(u); }
  };
  const paint = (steps = null, result = null) => {
    const c = connection(q.chain.family);
    const share = shareLink(q);
    const open = c ? unclear.get(q.chain.family) : null;
    const warn = open && open.address === c.address ? maybeSent(open) : null; // first in the sheet: on a phone the rest is below the fold
    const action = result ? null
      : answer ? h('button', { class: 'btn p big', type: 'button', onclick: () => answer(true) }, icon('lock'), 'Sign at the new amounts')
      : warn ? null
      : !c ? h('button', { class: 'btn p big', type: 'button', onclick: async () => { s.close(); await walletSheet(q.chain.family); if (connection(q.chain.family)) review(getQuote, { title }); } }, icon('wallet'), q.chain.family === 'solana' ? 'Connect a Solana wallet' : 'Connect a wallet')
        : h('button', { class: 'btn p big', type: 'button', disabled: !q.tradable || busy, onclick: sign }, icon('lock'), busy ? 'Waiting for your wallet…' : 'Sign in my wallet');
    put(body, warn,
      h('div', { class: 'rv-g' },
        h('section', { class: 'panel pb stack' }, h('div', { class: 'rv-h' }, chainMark(q.chain, 20), h('b', {}, q.chain.name), h('span', { class: 'sp' }), srcTag(q), h('button', { class: 'ib', type: 'button', 'aria-label': 'Refresh the quote', disabled: busy, onclick: load }, icon('refresh'))), amounts(q), h('h3', {}, 'Fees'), feeLines(q)),
        h('section', { class: 'stack' }, h('div', { class: 'panel pb stack' }, h('h3', {}, 'Checks'), checks(q)), h('div', { class: 'panel' }, venueTable(q, { max: 5 })))),
      steps ? h('ol', { class: 'steps' }, steps.map((st) => h('li', { class: st.state }, icon(st.state === 'done' ? 'check' : st.state === 'bad' ? 'x' : 'clock'), h('span', {}, st.text), st.href ? h('a', { href: st.href, target: '_blank', rel: 'noopener' }, 'Explorer', icon('ext', 14)) : null))) : null,
      result ? h('div', { class: 'row' }, h('a', { class: 'btn p', href: txUrl(q.chain, result.hash), target: '_blank', rel: 'noopener' }, icon('ext'), 'Open in the explorer'), share ? h('a', { class: 'btn', href: share, target: '_blank', rel: 'noopener' }, icon('share'), 'Share card') : null, h('button', { class: 'btn', type: 'button', onclick: () => s.close() }, 'Done')) : null,
      action,
      h('p', { class: 'risk' }, c ? `Signing wallet ${short(c.address)} (${c.name}). The output goes to the same account. ` : '', 'The order is built again for your wallet right before you sign. If it gives less than shown here, you see that first. The SDK refuses it if an approval or the swap points anywhere but the route\'s contract. Swaps can lose money.'));
  };
  // "Sign" comes back only after the order can no longer go through and the person has looked at the account
  const maybeSent = (u) => h('section', { class: 'panel pb stack', role: 'alert' },
    h('h3', {}, 'Your swap may have been sent'),
    h('p', {}, u.state === 'wait' ? 'The wallet did not say. The swap can still go through for about a minute. Do not sign another one yet.'
      : u.state === 'moved' ? 'Your account has sent a transaction since. Open it before you sign again: a second swap spends the amount twice.'
        : 'The wallet did not say. Look at your account first: a second swap spends the amount twice.'),
    h('div', { class: 'row' },
      accountUrl(u.chain, u.address) ? h('a', { class: 'btn p', href: accountUrl(u.chain, u.address), target: '_blank', rel: 'noopener' }, icon('ext'), 'Open my account') : null,
      u.state === 'wait' ? null : h('button', { class: 'btn', type: 'button', onclick: () => { unclear.delete(q.chain.family); load(); } }, icon('refresh'), 'It is not there, start again')));
  const watch = async (u) => {
    while (!closed && unclear.get(q?.chain.family) === u && u.state === 'wait') {
      await new Promise((r) => setTimeout(r, 3000));
      try { u.state = await u.check(); } catch { /* not read: it stays "wait" */ }
      if (u.state !== 'wait' && !closed && !busy) paint();
    }
  };
  async function sign() {
    if (busy) return; busy = true;
    const steps = [{ text: 'Building the order for your wallet', state: 'now' }];
    paint(steps);
    try {
      const r = await send(q, { onStep: (st) => {
        if (st.kind === 'approval') { steps[steps.length - 1].state = 'done'; steps.push({ text: 'Approve this exact amount in your wallet (one time for this swap)', state: 'now' }); }
        else if (st.kind === 'approval-sent') { steps[steps.length - 1].state = 'done'; steps[steps.length - 1].href = txUrl(q.chain, st.hash); steps.push({ text: 'Waiting for the approval to be included', state: 'now' }); }
        else if (st.kind === 'swap') { steps[steps.length - 1].state = 'done'; steps.push({ text: 'Check and sign the swap in your wallet', state: 'now' }); }
        if (!closed) paint(steps);
      }, confirm: (now) => new Promise((done) => {
        if (closed) { done(false); return; }
        q = { ...q, ...now };
        steps[steps.length - 1].state = 'done';
        steps.push({ text: `The price moved. You now get at least ${fmt(q.minOut, q.tout.decimals)} ${q.tout.symbol}`, state: 'now' });
        answer = (ok) => { answer = null; if (ok && !closed) paint(steps); done(ok); };
        paint(steps);
        body.querySelector('.btn.big')?.scrollIntoView({ block: 'nearest' });
      }) });
      steps[steps.length - 1].state = 'done';
      const rec = { hash: r.hash, chain: q.chain, tin: q.tin, tout: q.tout, inAmount: q.inAmount, outAmount: r.order?.outAmount ?? q.outAmount, at: Date.now(), status: 'sent' };
      sent.unshift(rec); sentSubs.forEach((f) => f());
      steps.push({ text: q.chain.family === 'solana' ? 'Sent. Solana confirms in a few seconds: check it in the explorer.' : 'Sent. Waiting for the chain to include it', state: q.chain.family === 'solana' ? 'done' : 'now', href: txUrl(q.chain, r.hash) });
      busy = false; if (!closed) paint(steps, r);
      toast('Swap sent from your wallet.', 'ok');
      if (q.chain.family === 'evm') {
        rh.waitForStatus(r.hash, q.chain.id).then((st) => {
          rec.status = st.status; sentSubs.forEach((f) => f());
          steps[steps.length - 1] = { text: st.status === 'success' ? 'Included. The swap is done.' : 'The transaction failed on chain. Nothing was swapped.', state: st.status === 'success' ? 'done' : 'bad', href: txUrl(q.chain, r.hash) };
          if (!closed) paint(steps, r);
        }).catch(() => { /* the explorer link stays */ });
      }
    } catch (e) {
      busy = false;
      if (e?.code === 'MAYBE_SENT') {
        const u = { chain: q.chain, address: connection(q.chain.family)?.address ?? q.taker, check: e.check, state: 'wait' };
        unclear.set(q.chain.family, u);
        steps[steps.length - 1].state = 'bad';
        if (!closed) { paint(steps); body.firstElementChild?.scrollIntoView({ block: 'center' }); watch(u); }
        toast(e.message, 'bad');
        return;
      }
      const d = toDemoError(e);
      steps[steps.length - 1].state = 'bad'; steps.push({ text: d.message, state: 'bad' });
      if (!closed) paint(steps); toast(d.message, 'bad');
    }
  }
  load();
  return s;
}

/** A tiny debounced runner: the newest call wins, older answers are dropped. */
export function latest(fn, wait = 350) {
  let t; let ac;
  return (...a) => { clearTimeout(t); ac?.abort(); ac = new AbortController(); const mine = ac; t = setTimeout(() => fn(mine.signal, ...a), wait); };
}
