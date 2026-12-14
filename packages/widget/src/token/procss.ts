// Styles of the Pro chart: RouterHouse Blueprint kit tokens (the --rh-* of the host), loaded with the pro chunk only.
export const PRO_CSS = `
.pro { --ph: 560px; display: grid; grid-template-columns: 44px minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); height: var(--ph); min-height: 360px; background: var(--rh-bg); border: 1px solid var(--rh-line); border-radius: var(--rh-radius); position: relative; outline-offset: -2px; color: var(--rh-ink); overflow: hidden; }
.pro.full { height: 100vh; border-radius: 0; border: 0; }
.pro.expand { height: calc(100svh - 24px); }
.ptop { grid-column: 1 / 3; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-bottom: 1px solid var(--rh-line); background: var(--rh-surface); overflow-x: auto; scrollbar-width: none; min-height: 48px; }
.ptop::-webkit-scrollbar { display: none; } .ptop > * { flex: none; }
.psym { display: flex; align-items: center; gap: 6px; font: 700 14px var(--rh-display); padding-right: 4px; } .psym img { border-radius: 50%; }
.ptabs { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); }
.pt, .pb { min-width: 44px; min-height: 40px; padding: 0 10px; border: 0; border-radius: calc(var(--rh-radius) - 2px); background: none; color: var(--rh-ink-2); cursor: pointer; font: 500 12px/16px var(--rh-mono); display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.pt[aria-pressed="true"] { background: var(--rh-accent); color: var(--rh-on-accent); } .pt:hover, .pb:hover { background: var(--rh-surface-2); } .pt[aria-pressed="true"]:hover { background: var(--rh-accent); }
.pb { min-height: 44px; border: 1px solid transparent; } .pb.wide { border-color: var(--rh-line-2); } .pb[aria-pressed="true"] { background: var(--rh-accent); color: var(--rh-on-accent); }
.psel { min-height: 40px; min-width: 44px; padding: 0 8px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); color: var(--rh-ink); font: 500 12px var(--rh-mono); }
.pdd { position: relative; } .pmenu { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; min-width: 200px; padding: 8px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-surface-2); box-shadow: 0 12px 32px rgba(0,0,0,.45); } .pmenu[hidden] { display: none; }
.plist { display: grid; gap: 4px; } .plist .pt { justify-content: flex-start; } .pin { min-height: 44px; padding: 0 10px; border: 1px solid var(--rh-line-2); border-radius: var(--rh-radius); background: var(--rh-bg); color: var(--rh-ink); font: 12px var(--rh-mono); width: 240px; max-width: 70vw; }
.prail { display: grid; align-content: start; gap: 2px; padding: 4px; border-right: 1px solid var(--rh-line); background: var(--rh-surface); overflow-y: auto; scrollbar-width: none; } .prail .pb { padding: 0; width: 36px; min-width: 36px; height: 44px; }
.pbottom { display: flex; align-items: center; gap: 8px; padding: 2px 8px 4px; border-top: 1px solid var(--rh-line); } .pbottom .pt { min-height: 32px; } .pbottom .infw { margin-left: 0; }
.pro.compact .lbl, .pro.compact .psym { display: none; }
.pmain { display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; min-width: 0; min-height: 0; }
.plegend { padding: 6px 10px 0; min-height: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--rh-ink); }
.pplot { position: relative; min-width: 0; min-height: 0; }
.pro .vstrip { margin: 0 56px 0 0; }
.pnote { align-self: center; min-width: 72px; }
.pro.narrow { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; }
.pro.narrow .ptop { grid-column: 1; } .pro.narrow .prail { grid-row: 3; display: flex; border-right: 0; border-top: 1px solid var(--rh-line); overflow-x: auto; overflow-y: hidden; padding: 4px 8px; gap: 4px; } .pro.narrow .prail .pb { flex: none; }
.pro.narrow .lbl { display: none; }
@media (prefers-reduced-motion: reduce) { .pro * { transition: none !important; animation: none !important; } }
`;
