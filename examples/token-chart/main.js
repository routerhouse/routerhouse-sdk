// The whole embed: one script and one tag. ?chain=<name or id>&token=<address> choose the token; attributes on the tag
// (layout, theme, range, referral, fee-bps + fee-recipient where the chain's integrator fees are open) are in
// packages/widget/README.md. This page is also the reference for a launchpad's coin page.
import { shell } from '../demo-kit/ui.js';
const SRC = 'https://routerhouse.xyz/sdk/0.4.0/routerhouse-token.js';
const load = (u) => import(/* @vite-ignore */ u);
load('../demo-kit/token/routerhouse-token.js').catch(() => load(SRC)).catch(() => {});
shell({ id: 'token-box', compact: true, wallet: false });
const box = document.getElementById('box'); const Q = new URLSearchParams(location.search);
for (const k of ['chain', 'token', 'layout', 'range', 'referral']) if (Q.get(k)) box.setAttribute(k, Q.get(k));
const sync = () => box.setAttribute('theme', document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); sync();
