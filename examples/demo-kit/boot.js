// The first script of every demo page: a tiny classic script in <head>, so the page paints before the demo's own
// modules arrive (2026-12-13: on slow 3G the page waited ~6 s for the whole module graph).
// 1. the theme the visitor picked, before the first paint (ui.js keeps it in step afterwards)
// 2. the page shows once the three kit fonts it paints first are in, at most 2.5 s: text laid out in the fallback font
//    is never shown, so nothing re-wraps when the font lands (the DCA note at 768 px moved 20 px). The fonts are
//    preloaded by the build, so this waits for the fonts only, never for a script.
(() => {
  const root = document.documentElement;
  const ok = ['dark', 'light', 'system'];
  let pref = new URLSearchParams(location.search).get('theme');
  if (!ok.includes(pref)) { try { pref = localStorage.getItem('rh-demo-theme'); } catch { pref = null; } }
  if (!ok.includes(pref)) pref = 'dark';
  root.dataset.themePref = pref;
  root.dataset.theme = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  const ready = () => { if (document.body) document.body.classList.add('rh-ready'); else document.addEventListener('DOMContentLoaded', ready, { once: true }); };
  const fonts = document.fonts;
  if (!fonts || !fonts.load) return ready();
  const want = ['400 16px Geist', '600 16px Geist', '600 16px Sora'];
  Promise.race([Promise.all(want.map((f) => fonts.load(f).catch(() => null))), new Promise((r) => setTimeout(r, 2500))]).then(ready, ready);
})();
