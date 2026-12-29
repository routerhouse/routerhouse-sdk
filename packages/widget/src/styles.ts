// The RouterHouse kit tokens (design/routerhouse-brand-2026-12-08/kit/tokens.css, PROPOSAL until the owner approves the
// kit), scoped to the widget's shadow root. Override any --rh-* custom property on the element to theme it.
export const CSS = `
:host { all: initial; display: block; max-width: 400px; font-family: var(--rh-text, "Geist", system-ui, -apple-system, "Segoe UI", sans-serif);
  --rh-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  --rh-bg: #0F0E0B; --rh-surface: #181611; --rh-surface-2: #211E17; --rh-line: #332F25; --rh-line-2: #48422F;
  --rh-ink: #FEF4E3; --rh-ink-2: #E6DAC3; --rh-muted: #B5AA94; --rh-accent: #FD7716; --rh-on-accent: #0F0E0B; --rh-accent-text: #FF8A3D;
  --rh-up: #5BC26A; --rh-down: #FF5C73; --rh-warn: #F5B547; --rh-r: 12px; color-scheme: dark; }
:host([theme="light"]) { --rh-bg: #FBF5E9; --rh-surface: #FFFDF8; --rh-surface-2: #F4EAD6; --rh-line: #E2D5BC; --rh-line-2: #CDBD9E;
  --rh-ink: #0F0E0B; --rh-ink-2: #3B372D; --rh-muted: #645C4E; --rh-accent-text: #A63F00; --rh-up: #296D2D; --rh-down: #C81E3A; --rh-warn: #8F5B00; color-scheme: light; }
:host([accent="lime"]) { --rh-accent: #C6F432; }
:host([accent="rail"]) { --rh-accent: #7C9BFF; }
* { box-sizing: border-box; }
.card { background: var(--rh-surface); color: var(--rh-ink); border: 1px solid var(--rh-line); border-radius: 16px; padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; font-size: 14px; line-height: 20px; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; }
.brand { font-weight: 600; font-size: 16px; letter-spacing: -.01em; }
input, button { font: inherit; color: inherit; }
.card { position: relative; }
.pick { display: inline-flex; align-items: center; gap: 6px; background: var(--rh-surface-2); border: 1px solid var(--rh-line); border-radius: 8px; height: 44px; padding: 0 12px; min-width: 0; max-width: 100%; cursor: pointer; font-weight: 600; white-space: nowrap; }
.pick:hover { border-color: var(--rh-line-2); }
.pick span { overflow: hidden; text-overflow: ellipsis; }
.pick svg { color: var(--rh-muted); flex: none; }
.pick.tok { background: var(--rh-surface); border-radius: 999px; }
/* a bottom sheet over the card, as tall as its rows (never the whole card with empty space under a short list) */
.sheet { position: absolute; left: 0; right: 0; bottom: 0; max-height: 100%; z-index: 2; background: var(--rh-surface); border-radius: 16px; border: 1px solid var(--rh-line-2); padding: 12px; display: grid; grid-template-rows: auto auto minmax(0, auto); align-content: start; gap: 8px; }
.sheet[hidden] { display: none; }
.sh { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.sheet .x { width: 44px; height: 44px; border: 0; background: none; border-radius: 8px; cursor: pointer; display: grid; place-items: center; color: var(--rh-muted); }
.sheet input { height: 44px; border-radius: 8px; border: 1px solid var(--rh-line); background: var(--rh-surface-2); padding: 0 12px; font-size: 16px; width: 100%; outline-offset: 2px; }
.rows { display: grid; align-content: start; gap: 4px; overflow: auto; min-height: 0; }
.rows button, .rows .rowl { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border: 1px solid transparent; border-radius: 8px; background: none; cursor: pointer; text-align: left; color: inherit; text-decoration: none; }
.rows button:hover, .rows button.on, .rows .rowl:hover { background: var(--rh-surface-2); border-color: var(--rh-line); }
.mk { border-radius: 999px; object-fit: contain; flex: none; }
.rows .sub { font-size: 12px; color: var(--rh-muted); }
.rows .lb { font-weight: 600; flex: 1; min-width: 0; }
.rows .muted { font-family: var(--rh-mono); font-size: 12px; }
.rows svg { color: var(--rh-accent-text); }
.rows .none { padding: 12px; }
.dot { width: 20px; height: 20px; border-radius: 999px; background: var(--rh-line-2); flex: none; }
.docs { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--rh-line); text-decoration: none; font-size: 13px; font-weight: 500; color: var(--rh-ink-2); }
.docs:hover { border-color: var(--rh-line-2); color: var(--rh-ink); }
.docs span { flex: 1; }
.docs svg { color: var(--rh-accent-text); flex: none; }
.side { background: var(--rh-surface-2); border: 1px solid var(--rh-line); border-radius: var(--rh-r); padding: 12px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
.side label { color: var(--rh-muted); font-size: 12px; line-height: 16px; }
.row { display: flex; align-items: center; gap: 8px; min-height: 40px; }
.row input { flex: 1; min-width: 0; background: transparent; border: 0; outline: none; font-family: var(--rh-mono); font-size: 24px; line-height: 32px; height: 44px; margin: -2px 0; padding: 0; }
.row .out { flex: 1; min-width: 0; font-family: var(--rh-mono); font-size: 24px; line-height: 32px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row .pick { flex: none; }
.flip { justify-self: center; width: 44px; height: 44px; border-radius: 999px; border: 1px solid var(--rh-line); background: var(--rh-surface); cursor: pointer; margin: -14px 0; display: grid; place-items: center; position: relative; z-index: 1; color: var(--rh-ink-2); }
.flip:hover { color: var(--rh-accent-text); border-color: var(--rh-line-2); }
.flip[hidden] { display: none; }
.facts { display: grid; gap: 4px; font-size: 12px; line-height: 16px; color: var(--rh-ink-2); align-content: start; min-height: 240px; }
.facts div { display: flex; justify-content: space-between; gap: 8px; }
.facts span:last-child { font-family: var(--rh-mono); text-align: right; }
.facts[hidden] { display: none; }
:host([compact]) .facts, :host([compact]) .venues { min-height: 0; } :host([compact]) .card > :is(.facts, .fee, .venues, .note, .docs) { order: 5; } :host([compact]) .card > :is(.go, .msg, .wallets) { order: 1; } /* the main button sits right under the amounts; the details follow */ :host([compact]) .note, :host([compact]) .docs { display: none; }
.venues { display: grid; gap: 2px; font-size: 12px; line-height: 16px; align-content: start; min-height: 128px; }
/* the quote's lines and up to four venues have their room from the first paint, so the card does not grow when a quote arrives */
.venues .v { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; padding: 4px 8px; border-radius: 8px; }
.venues .v.on { background: var(--rh-surface-2); }
.venues .v span:nth-child(2), .venues .v span:nth-child(3) { font-family: var(--rh-mono); }
.muted { color: var(--rh-muted); }
.note { font-size: 12px; line-height: 16px; color: var(--rh-muted); display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.rhby { position: relative; display: inline-flex; align-items: center; gap: 8px; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--rh-ink-2); text-decoration: none; } .rhby:hover span { text-decoration: underline; } .rhby img { box-sizing: border-box; width: 20px; height: 20px; padding: 2px; border-radius: 4px; background: #0F0E0B; flex: none; } .rhby::after { content: ""; position: absolute; inset: -12px -6px; }
.err { font-size: 13px; color: var(--rh-down); min-height: 0; }
.ok { font-size: 13px; color: var(--rh-up); }
/* the status line keeps its one line, empty or not: "Finding a route…" coming and going must not move the card (2026-12-13) */
[role="status"], [role="status"].err, [role="status"].ok, [role="status"].muted { min-height: 20px; font-size: 13px; line-height: 20px; }
.go { height: 44px; border-radius: 12px; border: 0; background: var(--rh-accent); color: var(--rh-on-accent); font-weight: 600; cursor: pointer; }
.go[disabled] { opacity: .5; cursor: default; }
.wallets { display: grid; gap: 8px; }
.wallets button { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--rh-line); background: var(--rh-surface-2); cursor: pointer; text-align: left; }
.wallets img { width: 24px; height: 24px; border-radius: 6px; }
.phone { display: grid; gap: 8px; margin-top: 4px; padding-top: 8px; border-top: 1px solid var(--rh-line); }
.phone-g { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.phone .pw { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--rh-line); background: var(--rh-surface-2); color: inherit; font: inherit; text-decoration: none; cursor: pointer; text-align: left; }
.phone .pw img { width: 24px; height: 24px; object-fit: contain; border-radius: 0; }
a { color: var(--rh-accent-text); }
:focus-visible { outline: 2px solid var(--rh-accent-text); outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) { .go { transition: filter 120ms; } .go:not([disabled]):hover { filter: brightness(1.08); } }

.facts .check { display: block; font-size: 12px; line-height: 16px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--rh-line); color: var(--rh-ink-2); }
.facts .check strong { font-weight: 600; margin-right: 4px; }
.facts .check.ok { color: var(--rh-ink-2); }
.facts .check.warn { border-color: var(--rh-warn); }
.facts .check.bad { border-color: var(--rh-down); }
`;
