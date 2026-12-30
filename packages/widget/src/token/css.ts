// Styles of <routerhouse-token>: RouterHouse Blueprint kit tokens, scoped to the shadow root (a constructed stylesheet,
// so a strict Content-Security-Policy without 'unsafe-inline' for styles works). Override any --rh-* on the tag to theme it.
export const TOKEN_CSS = `
:host { --corners: linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)), linear-gradient(var(--rh-accent), var(--rh-accent)); --pos: left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom; all: initial; display: block; max-width: 480px; container-type: inline-size; font-family: var(--rh-font, "Geist", system-ui, -apple-system, "Segoe UI", sans-serif);
  --rh-mono: "Geist Mono", "Geist Mono Fallback", ui-monospace, SFMono-Regular, Menlo, monospace; --rh-display: "Sora", "Sora Fallback", "Geist", "Geist Fallback", system-ui, sans-serif;
  --rh-bg: #0F0E0B; --rh-surface: #181611; --rh-surface-2: #211E17; --rh-line: #332F25; --rh-line-2: #48422F;
  --rh-ink: #FEF4E3; --rh-ink-2: #E6DAC3; --rh-muted: #B5AA94; --rh-accent: #FD7716; --rh-on-accent: #0F0E0B; --rh-accent-text: #FF8A3D;
  --rh-up: #5BC26A; --rh-down: #FF5C73; --rh-warn: #F5B547; --rh-radius: 8px; color-scheme: dark; }
:host([theme="light"]) { --rh-bg: #FBF5E9; --rh-surface: #FFFDF8; --rh-surface-2: #F4EAD6; --rh-line: #E2D5BC; --rh-line-2: #CDBD9E;
  --rh-ink: #0F0E0B; --rh-ink-2: #3B372D; --rh-muted: #645C4E; --rh-accent-text: #A63F00; --rh-up: #296D2D; --rh-down: #C81E3A; --rh-warn: #8F5B00; color-scheme: light; }
@media (prefers-color-scheme: light) { :host([theme="auto"]) { --rh-bg: #FBF5E9; --rh-surface: #FFFDF8; --rh-surface-2: #F4EAD6; --rh-line: #E2D5BC; --rh-line-2: #CDBD9E; --rh-ink: #0F0E0B; --rh-ink-2: #3B372D; --rh-muted: #645C4E; --rh-accent-text: #A63F00; --rh-up: #296D2D; --rh-down: #C81E3A; --rh-warn: #8F5B00; color-scheme: light; } }
:host([layout="terminal"]), :host([data-l="terminal"]) { max-width: 1320px; }
:host([layout="chart"]), :host([layout="swap"]) { max-width: 480px; } :host([layout="auto"]), :host([fit]) { max-width: none; }
* { box-sizing: border-box; }
button, input { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--rh-accent-text); outline-offset: 2px; }
.box { color: var(--rh-ink); background: var(--rh-surface); border: 1px solid var(--rh-line); border-radius: calc(var(--rh-radius) + 4px); padding: 12px; display: grid; gap: 6px; position: relative; font-size: 14px; line-height: 20px;
  background-image: var(--corners);
  background-repeat: no-repeat; background-size: var(--c, 16px) 2px, 2px var(--c, 16px), var(--c, 16px) 2px, 2px var(--c, 16px), var(--c, 16px) 2px, 2px var(--c, 16px), var(--c, 16px) 2px, 2px var(--c, 16px); background-position: var(--pos); }
.mono { font-family: var(--rh-mono); font-variant-numeric: tabular-nums; }
.muted { color: var(--rh-muted); } .small { font-size: 12px; line-height: 16px; } .up { color: var(--rh-up); } .down { color: var(--rh-down); }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .sp { flex: 1; }
.head { display: flex; align-items: center; gap: 12px; }
.logo.kit { background: #1A1814 url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2264%22%20height=%2264%22%20viewBox=%220%200%2064%2064%22%20%3E%3Cg%20fill=%22none%22%20stroke=%22%23FEF4E3%22%20stroke-linecap=%22round%22%20stroke-linejoin=%22round%22%3E%3Cpath%20d=%22M10%2029%2032%2011l22%2018%22%20stroke-width=%226%22/%3E%3Cpath%20d=%22M15%2052l17-21%2017%2021M32%2052V31%22%20stroke-width=%224%22/%3E%3C/g%3E%3Ccircle%20cx=%2215%22%20cy=%2252%22%20r=%225%22%20fill=%22%23FEF4E3%22/%3E%3Ccircle%20cx=%2232%22%20cy=%2252%22%20r=%225%22%20fill=%22%23FEF4E3%22/%3E%3Ccircle%20cx=%2249%22%20cy=%2252%22%20r=%225%22%20fill=%22%23FEF4E3%22/%3E%3Ccircle%20cx=%2232%22%20cy=%2231%22%20r=%226.5%22%20fill=%22%23FD7716%22/%3E%3C/svg%3E") center / 72% no-repeat; border: 1px solid var(--rh-line-2); box-sizing: border-box; }
.logos { position: relative; flex: none; } .logo { width: 36px; height: 36px; border-radius: 50%; background: var(--rh-surface-2); object-fit: cover; display: block; }
.chainmk { position: absolute; right: -4px; bottom: -4px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--rh-surface); background: var(--rh-surface-2); }
.sym { font: 700 18px/22px var(--rh-display); display: flex; align-items: center; gap: 6px; min-width: 0; } .sym .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .nm { font: 400 14px var(--rh-font, inherit); color: var(--rh-muted); }
.px { font: 500 24px/28px var(--rh-mono); text-align: right; position: relative; } .px.tick { animation: tick .7s ease-out; } @keyframes tick { from { text-shadow: 0 0 12px var(--rh-accent); } } .px.tick-up { color: var(--rh-up); } .px.tick-down { color: var(--rh-down); } .px { transition: color .6s; }
.chip { display: inline-flex; align-items: center; gap: 4px; min-height: 24px; padding: 0 8px; border-radius: 999px; border: 1px solid var(--rh-line-2); font-size: 12px; line-height: 16px; background: var(--rh-surface-2); color: var(--rh-ink-2); }
.chip.ok { color: var(--rh-up); } .chip.warn { color: var(--rh-warn); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--rh-up); animation: pulse 2s ease-out infinite; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--rh-up) 55%, transparent); } 80%, 100% { box-shadow: 0 0 0 8px transparent; } }
:host([layout="terminal"]) .head .stats, :host([data-l="terminal"]) .head .stats { display: flex; gap: 4px 20px; margin-left: 12px; flex: 0 1 auto; } .head .stats > div { min-width: 0; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(60px, 1fr)); gap: 4px 12px; margin: 0; }
.stats div { display: grid; gap: 2px; } .stats dt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 12px; line-height: 16px; letter-spacing: .06em; text-transform: uppercase; color: var(--rh-muted); } .stats dd { margin: 0; white-space: nowrap; display: flex; align-items: center; font: 500 14px/20px var(--rh-mono); }
.tabs { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); }
.tabs button, .ibtn { min-width: 44px; min-height: 44px; padding: 0 12px; border: 0; border-radius: calc(var(--rh-radius) - 2px); background: none; cursor: pointer; color: var(--rh-ink-2); font: 500 12px/16px var(--rh-mono); }
.tabs button[aria-pressed="true"] { background: var(--rh-accent); color: var(--rh-on-accent); }
.ibtn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 1px solid transparent; font-family: inherit; } .ibtn:hover { background: var(--rh-surface-2); border-color: var(--rh-line-2); }
.chartbox { position: relative; height: 196px; } :host([layout="terminal"]) .chartbox , :host([data-l="terminal"]) .chartbox  { height: 440px; } .cb { position: relative; }
.toolbar { display: flex; align-items: center; gap: 8px; }
.last { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--rh-accent); pointer-events: none; z-index: 2; box-shadow: 0 0 0 2px var(--rh-surface); }
.last::after { content: ""; position: absolute; inset: -4px; border-radius: 50%; border: 2px solid var(--rh-accent); animation: ping 1.8s ease-out infinite; }
.last.flash { animation: flash .8s ease-out; } @keyframes ping { from { transform: scale(.6); opacity: .9; } to { transform: scale(2.4); opacity: 0; } } @keyframes flash { 0% { transform: scale(2.2); } 100% { transform: scale(1); } }
.infw { position: relative; display: inline-flex; vertical-align: middle; } .inf { position: relative; width: 16px; height: 16px; margin-left: 4px; padding: 0; border: 1px solid var(--rh-line-2); border-radius: 50%; background: none; color: var(--rh-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; } .inf::after { content: ""; position: absolute; inset: -14px; }
.pop { position: absolute; z-index: 6; right: -8px; top: 22px; width: max-content; max-width: min(260px, 70vw); padding: 8px 10px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); color: var(--rh-ink-2); font: 400 12px/16px var(--rh-font, inherit); text-transform: none; letter-spacing: 0; text-align: left; box-shadow: 0 8px 24px rgba(0,0,0,.35); } .pop[hidden] { display: none; }
.head .row { flex-wrap: nowrap; gap: 4px; }
.mid { display: grid; gap: 4px; } @container (min-width: 761px) { :host([layout="terminal"]) .mid , :host([data-l="terminal"]) .mid  { grid-template-columns: 1fr 1fr; gap: 16px; align-items: center; } }
.mid .chip { justify-self: start; }
.prow, .rt { display: flex; align-items: center; gap: 8px; min-height: 24px; } .rt .route { flex: 1; min-width: 0; }
.tr.mk img { width: 20px; height: 20px; } .tr.mk .dot { flex: none; }
.chartbox.sparse::after { content: attr(data-note); position: absolute; left: 8px; top: 4px; font-size: 12px; color: var(--rh-muted); }
.vstrip { position: relative; height: 28px; border-top: 1px dashed var(--rh-line-2); overflow: hidden; }
.vm { position: absolute; top: 2px; height: 28px; min-width: 28px; transform: translateX(-50%); padding: 0 6px; border: 0; border-radius: 999px; background: var(--rh-surface-2); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; box-shadow: 0 0 0 2px var(--rh-line-2); font: 500 12px/16px var(--rh-mono); }
.vm.buy { box-shadow: 0 0 0 2px var(--rh-up); } .vm.sell { box-shadow: 0 0 0 2px var(--rh-down); } .vm.mix { box-shadow: 0 0 0 2px var(--rh-warn); }
.vm img { width: 16px; height: 16px; border-radius: 50%; } .vm::after { content: ""; position: absolute; inset: -8px -4px; } .vm.fresh { animation: drop .6s cubic-bezier(.2,.7,.2,1); }
@keyframes drop { 0% { transform: translate(-50%, -24px) scale(.5); opacity: 0; } 70% { transform: translate(-50%, 2px) scale(1.15); } 100% { transform: translate(-50%, 0) scale(1); opacity: 1; } }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } @container (max-width: 400px) { .toolbar .lbl { display: none; } .stats dt { font-size: 12px; letter-spacing: .03em; } } @container (max-width: 520px) { .two { grid-template-columns: 1fr; } }
.pbar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--rh-line); margin: 0; flex: 1; min-width: 40px; } .pbar .b { background: var(--rh-up); } .pbar .s { background: var(--rh-down); }
.route { display: flex; align-items: center; gap: 8px; } .route .n { padding: 4px 8px; border: 1px solid var(--rh-line-2); border-radius: 6px; font: 600 12px var(--rh-mono); } .route .ln { flex: 1; min-width: 16px; border-top: 2px dashed var(--rh-accent); } .route img { width: 28px; height: 28px; border-radius: 50%; }
details.fold { border: 1px solid var(--rh-line); border-radius: var(--rh-radius); background: var(--rh-surface); } details.fold > summary { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; cursor: pointer; list-style: none; font-weight: 600; } details.fold > summary::-webkit-details-marker { display: none; }
details.fold > .in { padding: 0 12px 12px; display: grid; gap: 8px; } details.swapd { position: sticky; bottom: 8px; z-index: 3; background: var(--rh-surface); } details.swapd > summary { background: var(--rh-accent); color: var(--rh-on-accent); border-radius: var(--rh-radius); } details.swapd[open] > summary { border-radius: var(--rh-radius) var(--rh-radius) 0 0; }
.tr { display: flex; align-items: center; gap: 8px; min-height: 36px; border-top: 1px solid var(--rh-line); font-size: 12px; } .tr img { width: 16px; height: 16px; border-radius: 50%; } .tr.fresh { animation: rowin .6s ease-out; } @keyframes rowin { from { background: color-mix(in srgb, var(--rh-accent) 22%, transparent); } }
.tr a { color: var(--rh-accent-text); min-width: 44px; min-height: 36px; display: inline-flex; align-items: center; justify-content: center; }
.ck > summary { list-style: none; cursor: pointer; min-height: 28px; display: flex; align-items: center; } .ck > summary::-webkit-details-marker { display: none; } .ck { display: grid; gap: 2px; font-size: 12px; line-height: 16px; } .ck b { display: flex; gap: 8px; align-items: center; font-weight: 600; } .ck i { width: 8px; height: 8px; border-radius: 50%; background: var(--rh-up); } .ck i.found { background: var(--rh-warn); } .ck i.info { background: #8FA8F0; } .ck p { margin: 0 0 0 16px; color: var(--rh-ink-2); }
.bar { height: 8px; border-radius: 999px; background: var(--rh-line); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--rh-accent); }
.state { display: grid; gap: 8px; justify-items: center; padding: 24px 12px; text-align: center; color: var(--rh-muted); } .state strong { color: var(--rh-ink); } .state svg { color: var(--rh-line-2); animation: blink 2s ease-in-out infinite alternate; } @keyframes blink { from { opacity: .35; } }
.btn { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 0; border-radius: var(--rh-radius); background: var(--rh-accent); color: var(--rh-on-accent); font-weight: 600; cursor: pointer; text-decoration: none; }
.toasts { position: absolute; right: 12px; top: 12px; display: grid; gap: 6px; z-index: 5; } .toast { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); box-shadow: 0 8px 24px rgba(0,0,0,.4); animation: tin .3s cubic-bezier(.2,.7,.2,1); } .toast.m { border-color: var(--rh-accent); } .toast img { width: 16px; height: 16px; border-radius: 50%; } @keyframes tin { from { transform: translateY(-8px); opacity: 0; } }
.rhby { position: relative; display: inline-flex; align-items: center; gap: 8px; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--rh-ink-2); text-decoration: none; } .rhby:hover span { text-decoration: underline; } .rhby img { box-sizing: border-box; width: 20px; height: 20px; padding: 2px; border-radius: 4px; background: #0F0E0B; flex: none; } .rhby::after { content: ""; position: absolute; inset: -12px -6px; }
.by { display: flex; align-items: center; gap: 8px; font-size: 12px; line-height: 16px; color: var(--rh-muted); } .by a:not(.rhby) { color: var(--rh-ink-2); }
.terminal { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr) 360px; align-items: start; } .terminal > .main, .terminal > .dock { display: grid; gap: 12px; min-width: 0; }
@container (max-width: 760px) { .terminal { grid-template-columns: minmax(0, 1fr); } }
.skeleton { height: 240px; border-radius: var(--rh-radius); background: var(--rh-surface-2); animation: blink 1.2s ease-in-out infinite alternate; }
/* Blueprint: the kit's drafting grid fades in from the top, corner marks on every frame, mono section labels with the orange square */
.box::before { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; background-image: linear-gradient(var(--rh-line) 1px, transparent 1px), linear-gradient(90deg, var(--rh-line) 1px, transparent 1px); background-size: 24px 24px; opacity: .45; -webkit-mask-image: linear-gradient(#000, transparent 55%); mask-image: linear-gradient(#000, transparent 55%); }
.box > *:not(.toasts):not(.swapd) { position: relative; }
.cb::before, .chartwrap .cb::after { content: ""; position: absolute; inset: -1px; pointer-events: none; z-index: 3; background-repeat: no-repeat; background-image: var(--corners); background-size: var(--c) 2px, 2px var(--c), var(--c) 2px, 2px var(--c), var(--c) 2px, 2px var(--c), var(--c) 2px, 2px var(--c); background-position: var(--pos); --c: 10px; }
.cb::after { display: none; }
.cb { border: 1px solid var(--rh-line); border-radius: 4px; background: var(--rh-bg); }
details.fold:not(.swapd) > summary { font: 600 12px/16px var(--rh-mono); text-transform: uppercase; letter-spacing: .08em; }
details.fold:not(.swapd) > summary::before { content: ""; width: 6px; height: 6px; background: var(--rh-accent); flex: none; }
details.swapd > summary { justify-content: space-between; } .qs { font: 500 12px/16px var(--rh-mono); }
.lnk { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 0 12px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); color: var(--rh-ink-2); text-decoration: none; font: 500 12px/16px var(--rh-mono); transition: border-color .15s, color .15s, background .15s; }
.lnk:hover { border-color: var(--rh-accent); color: var(--rh-accent-text); background: var(--rh-surface-2); } .lnk:active { transform: translateY(1px); }
.btn { transition: filter .15s, transform .1s; } .btn:hover { filter: brightness(1.08); } .btn:active { transform: translateY(1px); } .btn.full { width: 100%; justify-content: center; gap: 8px; }
.sbox { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--rh-line); border-radius: calc(var(--rh-radius) + 2px); background: var(--rh-bg); }
.fld { display: grid; gap: 4px; padding: 8px 12px; border: 1px solid var(--rh-line); border-radius: var(--rh-radius); background: var(--rh-surface-2); } .row.nw { flex-wrap: nowrap; }
.num { flex: 1; min-width: 0; width: 100%; padding: 0; border: 0; background: none; outline-offset: 4px; font: 500 24px/32px var(--rh-mono); color: var(--rh-ink); }
.chip.big { min-height: 32px; padding: 0 10px; font-weight: 600; flex: none; } .chip img { border-radius: 50%; }
.fl { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 24px; font-size: 12px; line-height: 16px; } .fl > span:last-child { text-align: right; } .fl.on { background: var(--rh-surface-2); } .sven .fl { padding: 0 4px; }
.fees { display: grid; gap: 2px; padding-top: 8px; border-top: 1px dashed var(--rh-line-2); } .fees:empty { display: none; } .fh { display: flex; justify-content: space-between; font: 600 12px/16px var(--rh-mono); text-transform: uppercase; letter-spacing: .08em; }
.tt { display: grid; grid-template-columns: 20px 36px 64px 104px minmax(0, 1fr) 44px 32px; gap: 8px; align-items: center; min-height: 32px; padding: 0 4px; font-size: 12px; } .tt.tb { background: color-mix(in srgb, var(--rh-up) 8%, transparent); } .tt.ts { background: color-mix(in srgb, var(--rh-down) 8%, transparent); }
.tt a { min-height: 32px; position: relative; } .tt a::after { content: ""; position: absolute; inset: -6px 0; } .tt .px2, .tt .vn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tr.th { min-height: 24px; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; border-top: 0; }
@container (max-width: 560px) { .tt { grid-template-columns: 20px 36px 64px minmax(0, 1fr) 44px 32px; } .tt .vn { display: none; } }
.tr.mk { min-height: 28px; } .ck > summary { min-height: 24px; } .dock details.fold > summary { min-height: 36px; }
.pb:focus-visible, .btn:focus-visible, .lnk:focus-visible { outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .btn, .lnk { transition: none; } .dot, .vm.fresh, .tr.fresh, .toast, .state svg, .skeleton { animation: none; } .px { transition: none; } }
/* compact scale, fit-to-window and width-driven layouts (the box reads ITS OWN width; the page never decides) */
.box { font-size: 13px; line-height: 20px; gap: 8px; padding: 12px; }
.sym { font-size: 16px; line-height: 20px; } .px { font-size: 20px; line-height: 24px; }
.stats { grid-template-columns: repeat(auto-fit, minmax(72px, max-content)); gap: 4px 20px; } .stats dd { font-size: 13px; }
.stats dt { font-size: 12px; }
.tabs button[aria-pressed="false"], .ibtn { color: var(--rh-ink-2); }
.chip.curve { color: var(--rh-accent-text); border-color: var(--rh-accent-text); } .chip.flag { font-family: var(--rh-mono); }
details.fees-d { border: 0; } details.fees-d > summary { display: flex; align-items: center; gap: 8px; min-height: 32px; cursor: pointer; list-style: none; font: 500 12px/16px var(--rh-mono); color: var(--rh-ink-2); } details.fees-d > summary::-webkit-details-marker { display: none; } details.fees-d > summary .sp { flex: 1; }
details.fees-d > summary::after { content: ""; width: 6px; height: 6px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(45deg); margin: -3px 2px 0 0; } details.fees-d[open] > summary::after { transform: rotate(225deg); margin-top: 3px; }
.kit { display: block; }
:host([fit]) { display: block; height: 100%; min-height: 0; }
:host([fit]) .box { height: 100%; min-height: 0; overflow: auto; }
:host([fit]) .chartbox { height: clamp(300px, calc(100dvh - 330px), 560px); }
:host([layout="auto"]) .chartbox, :host([fit]) .chartbox { min-height: 280px; }
:host([fit][data-l="terminal"]) .box, :host([fit][layout="terminal"]) .box { overflow: hidden; }
@container (min-width: 1100px) {
  :host([fit]) .terminal { height: 100%; min-height: 0; align-items: stretch; }
  :host([fit]) .terminal > .main, :host([fit]) .terminal > .dock { overflow: auto; min-height: 0; align-content: start; scrollbar-width: thin; }
  .terminal { grid-template-columns: minmax(0, 1fr) 380px; }
}
@container (min-width: 720px) and (max-width: 1099px) { .chartbox { height: 320px; } :host([fit]) .chartbox { height: min(320px, 24dvh); } details.swapd { position: static; } .stats { gap: 4px 28px; } }
@container (max-width: 719px) { details.swapd { position: sticky; bottom: 0; } }

@container (max-width: 719px) {
  /* phone: the page scrolls (not the box), the chart is about 45 % of the screen, the buy bar sticks to the bottom */
  :host([fit]) .box { height: auto; overflow: visible; }
  :host([fit]) .chartbox, :host([layout="auto"]) .chartbox { height: clamp(220px, 40dvh, 400px); }
  details.swapd { position: sticky; bottom: 0; }
}
@container (max-width: 520px) { .head { flex-wrap: wrap; row-gap: 4px; } .head > div:first-of-type + div { flex: 1 1 140px; } .head .sp { display: none; } .head > div:last-child { margin-left: auto; } }
.by a:not(.rhby) { position: relative; } .by a:not(.rhby)::after { content: ""; position: absolute; inset: -14px -6px; }
.tabs button, .ibtn { min-height: 44px; }
button.inf { position: relative; } button.inf::after { content: ""; position: absolute; inset: -15px; }
/* no shift while the box loads (terminal): the pro chart's 620 px and the swap box with its quote details (checks + venues) have their room before they arrive */
:host([layout="terminal"]) [data-pro] > .skeleton, :host([data-l="terminal"]) [data-pro] > .skeleton { height: 620px; }
@container (min-width: 1100px) { .terminal .dock routerhouse-swap { display: block; min-height: 722px; } }
`;
