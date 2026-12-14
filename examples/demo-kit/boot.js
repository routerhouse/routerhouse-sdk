// The first script of every demo page: a tiny classic script in <head>, before the demo's own modules arrive.
// 1. the theme the visitor picked, before the first paint (ui.js keeps it in step afterwards);
// 2. it asks for the three kit fonts the page paints first (also preloaded by the build), so they are in early, and
//    marks <html class="rh-fonts"> once they are (at most 1.5 s): the page head in the HTML shows then, before any module;
// The page itself shows once ui.js drew the shell AND those fonts are in (max 2.5 s): content the modules draw late
// and text laid out in the fallback font are never shown moving (2026-12-13: showing <main> before the modules ran
// moved /agent/, /telegram/, /discord/ and /dca/ at 768 px by 0.04-0.12).
(() => {
  const root = document.documentElement;
  const ok = ['dark', 'light', 'system'];
  let pref = new URLSearchParams(location.search).get('theme');
  if (!ok.includes(pref)) { try { pref = localStorage.getItem('rh-demo-theme'); } catch { pref = null; } }
  if (!ok.includes(pref)) pref = 'dark';
  root.dataset.themePref = pref;
  root.dataset.theme = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  const fonts = document.fonts;
  const shown = () => root.classList.add('rh-fonts');
  if (!fonts || !fonts.load) return shown();
  const want = ['400 16px Geist', '600 16px Geist', '600 16px Sora'];
  window.rhFonts = Promise.all(want.map((f) => fonts.load(f).catch(() => null)));
  Promise.race([window.rhFonts, new Promise((r) => setTimeout(r, 1500))]).then(shown, shown);
})();
