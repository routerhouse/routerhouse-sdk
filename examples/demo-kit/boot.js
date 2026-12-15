// The first script of every demo page: a tiny classic script in <head>, before the demo's own modules arrive.
// 1. the theme the visitor picked, before the first paint (ui.js keeps it in step afterwards);
// 2. it asks for the kit fonts the page paints first (the ones its HTML preloads), so they are in early, and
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
  // ?embed=1: the page inside a docs page (lazy iframe): no site header, footer or title block, only the tool
  if (new URLSearchParams(location.search).get('embed') === '1') root.classList.add('embed');
  root.dataset.themePref = pref;
  root.dataset.theme = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  const fonts = document.fonts;
  const shown = () => root.classList.add('rh-fonts');
  if (!fonts || !fonts.load) return shown();
  // the faces this page paints first = the fonts its HTML preloads (the build picks them per page)
  const want = [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => { const m = l.href.match(/(geist-sans|geist-mono|sora)-latin-(\d+)-normal/); return m && `${m[2]} 16px ${{ 'geist-sans': 'Geist', 'geist-mono': '"Geist Mono"', sora: 'Sora' }[m[1]]}`; }).filter(Boolean);
  window.rhFonts = Promise.all(want.map((f) => fonts.load(f).catch(() => null)));
  Promise.race([window.rhFonts, new Promise((r) => setTimeout(r, 1500))]).then(shown, shown);
})();
