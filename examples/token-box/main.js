// The token box demo: the live element, a layout switch and the code to copy. ?chain=&token=&layout= pick the token.
// The element: this repo's build when the demos site serves one (../demo-kit/token), else the hosted file the snippet shows.
const SRC = 'https://routerhouse.xyz/sdk/0.4.0/routerhouse-token.js';
const LOCAL = '../demo-kit/token/routerhouse-token.js';
const load = (u) => import(/* @vite-ignore */ u);
load(LOCAL).catch(() => load(SRC)).catch(() => {});
import { shell } from '../demo-kit/ui.js';
shell({ id: 'token' });
const box = document.getElementById('box');
const Q = new URLSearchParams(location.search);
if (Q.get('chain')) box.setAttribute('chain', Q.get('chain'));
if (Q.get('token')) box.setAttribute('token', Q.get('token'));
if (Q.get('layout') === 'terminal') box.setAttribute('layout', 'terminal');
function code() {
  const lay = box.getAttribute('layout');
  document.getElementById('code').textContent = `<script type="module" src="${SRC}"></script>\n<routerhouse-token chain="${box.getAttribute('chain')}" token="${box.getAttribute('token')}"${lay && lay !== 'card' ? ` layout="${lay}"` : ''}></routerhouse-token>`;
}
for (const b of document.querySelectorAll('.tb-seg button')) b.addEventListener('click', () => {
  box.setAttribute('layout', b.dataset.layout);
  for (const x of document.querySelectorAll('.tb-seg button')) x.setAttribute('aria-pressed', String(x === b));
  code();
});
document.getElementById('copy').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText(document.getElementById('code').textContent); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Select'; }
  setTimeout(() => { e.target.textContent = 'Copy'; }, 1500);
});
code();
// follow the demo's theme switch (Dark, Light, System): the element takes light or dark from the page
const root = document.documentElement;
const sync = () => box.setAttribute('theme', root.dataset.theme === 'light' ? 'light' : 'dark');
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); sync();
