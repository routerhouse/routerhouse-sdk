// Extra rules of the Solana side of the swap box. The card, rows, pickers and buttons are the swap box's own (styles.ts).
export const SOL_CSS = `
.facts, .venues { min-height: 0; }
.pick .mk, .pick .dot { width: 20px; height: 20px; }
.tok-locked { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 600; }
.facts .warn { color: var(--rh-warn); }
.facts .bad { color: var(--rh-down); }
.facts .vn { display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.venues .v span:first-child { display: inline-flex; align-items: center; gap: 8px; }
.who { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; font-size: 13px; color: var(--rh-ink-2); }
.who span { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.who img { width: 20px; height: 20px; border-radius: 6px; }
.lk { min-height: 44px; padding: 0 8px; border: 0; background: none; color: var(--rh-accent-text); cursor: pointer; font-weight: 600; font-size: 13px; }
.hint { padding: 12px; font-size: 13px; line-height: 20px; color: var(--rh-ink-2); }
.dlg { position: absolute; inset: 0; z-index: 3; background: var(--rh-surface); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px; overflow: auto; }
.dlg[hidden] { display: none; }
.dlg h2 { margin: 0; font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; outline: none; }
.dlg p { margin: 0; color: var(--rh-ink-2); }
.pair { display: grid; grid-template-columns: fit-content(40%) 16px minmax(0, 1fr); align-items: center; gap: 8px; padding: 12px; border: 1px solid var(--rh-line); border-radius: 12px; background: var(--rh-surface-2); }
.pair > div { display: grid; gap: 2px; min-width: 0; }
.pair > div:last-child { justify-items: end; text-align: right; }
.pair small { font-size: 12px; line-height: 16px; color: var(--rh-muted); }
.pair b { display: inline-flex; align-items: center; gap: 6px; font-family: var(--rh-mono); font-weight: 500; font-size: 16px; line-height: 24px; max-width: 100%; overflow-wrap: anywhere; }
.pair svg { color: var(--rh-accent-text); transform: rotate(-90deg); }
.kv { display: grid; gap: 0; margin: 0; }
.kv > div { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--rh-line); font-size: 13px; line-height: 20px; }
.kv dt { color: var(--rh-muted); }
.kv dd { margin: 0; text-align: right; overflow-wrap: anywhere; }
.kv dd small { display: block; font-size: 12px; line-height: 16px; color: var(--rh-muted); }
.ck { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: 13px; line-height: 20px; }
.ck li { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 8px; color: var(--rh-ink-2); }
.ck svg { margin-top: 2px; color: var(--rh-up); }
.ck .warn svg { color: var(--rh-warn); }
.ck .bad svg { color: var(--rh-down); }
.act { display: grid; gap: 8px; margin-top: auto; }
.act .go { width: 100%; }
.act .alt { height: 44px; border-radius: 12px; border: 1px solid var(--rh-line-2); background: none; cursor: pointer; font-weight: 600; }
.act .alt:hover { background: var(--rh-surface-2); }
.act a { display: grid; place-items: center; min-height: 44px; font-weight: 600; }
.loss { padding: 12px; border: 1px solid var(--rh-down); border-radius: 12px; display: grid; gap: 8px; }
.loss b { font-family: var(--rh-mono); font-size: 32px; line-height: 40px; font-weight: 500; color: var(--rh-down); }
.lossbar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--rh-up); }
.lossbar i { background: var(--rh-down); }
.yes { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 44px; cursor: pointer; font-size: 14px; line-height: 20px; }
.yes input { width: 20px; height: 20px; margin: 0; accent-color: var(--rh-accent); }
.left { height: 4px; border-radius: 999px; background: var(--rh-surface-2); overflow: hidden; }
.left i { display: block; height: 100%; background: var(--rh-accent); transform-origin: left; }
.steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.steps li { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 12px; min-height: 44px; align-items: start; color: var(--rh-muted); position: relative; padding-bottom: 12px; }
.steps li:not(:last-child)::before { content: ""; position: absolute; left: 11px; top: 24px; bottom: 0; width: 2px; background: var(--rh-line-2); }
.steps li > i { width: 24px; height: 24px; border-radius: 999px; border: 2px solid var(--rh-line-2); display: grid; place-items: center; background: var(--rh-surface); z-index: 1; }
.steps li.on, .steps li.done { color: var(--rh-ink); }
.steps li.on > i { border-color: var(--rh-accent); }
.steps li.on > i::after { content: ""; width: 8px; height: 8px; border-radius: 999px; background: var(--rh-accent); }
.steps li.done > i { border-color: var(--rh-up); color: var(--rh-up); }
.steps li.done:not(:last-child)::before { background: var(--rh-up); }
.steps li.bad > i { border-color: var(--rh-down); color: var(--rh-down); }
.sk { height: 44px; border-radius: 12px; background: var(--rh-surface-2); }
@media (prefers-reduced-motion: no-preference) {
  .dlg:not([hidden]) { animation: up 160ms ease-out; }
  .left i { animation: left var(--t, 45s) linear forwards; }
  .steps li.on > i::after, .sk { animation: beat 1.2s ease-in-out infinite; }
  .steps li.done > i { animation: pop 180ms ease-out; }
}
@keyframes up { from { transform: translateY(12px); opacity: 0; } }
@keyframes left { to { transform: scaleX(0); } }
@keyframes beat { 50% { opacity: .45; } }
@keyframes pop { from { transform: scale(.6); } }
`;
