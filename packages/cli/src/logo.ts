// The Roofline mark (RouterHouse kit, brand/mark-roofline-on-dark.svg) drawn in the terminal from the kit SVG's own
// geometry: no image file is shipped and nothing is redrawn by hand. The SVG (viewBox 0 0 64 64) is:
//   roof      M10 29 32 11 54 29          stroke cream #FEF4E3, width 6, round caps and joins
//   branches  M15 52 32 31 49 52, M32 52 V31   stroke cream, width 4
//   venues    circles r5 at (15,52) (32,52) (49,52), cream
//   route dot circle r6.5 at (32,31), ember #FD7716 (drawn last)
// Three ways to show it, picked from the terminal (or ROUTERHOUSE_LOGO=kitty|iterm|sixel|blocks|text|off):
//   kitty  Kitty graphics protocol (kitty, Ghostty, WezTerm with kitty images on): a PNG made here from the geometry
//   iterm  iTerm2 inline images (iTerm2, WezTerm): the same PNG
//   sixel  Sixel (foot, mlterm, Windows Terminal 1.22+ when asked with ROUTERHOUSE_LOGO=sixel)
//   blocks Unicode half blocks in 24-bit colour (any truecolor terminal): 2 pixels per cell
//   text   the line-drawn mark in brand.ts (no colour support, pipes)
import { deflateSync } from 'node:zlib';
import { TOKENS } from './brand.js';

type Seg = { ax: number; ay: number; bx: number; by: number; r: number };
type Disc = { x: number; y: number; r: number };
const segs = (pts: number[][], width: number): Seg[] =>
  pts.slice(1).map((p, i) => ({ ax: pts[i][0], ay: pts[i][1], bx: p[0], by: p[1], r: width / 2 }));

/** The kit SVG's shapes, in its own 64 x 64 units. */
export const ROOFLINE = {
  cream: {
    segs: [...segs([[10, 29], [32, 11], [54, 29]], 6), ...segs([[15, 52], [32, 31], [49, 52]], 4), ...segs([[32, 52], [32, 31]], 4)],
    discs: [{ x: 15, y: 52, r: 5 }, { x: 32, y: 52, r: 5 }, { x: 49, y: 52, r: 5 }] as Disc[],
  },
  ember: { segs: [] as Seg[], discs: [{ x: 32, y: 31, r: 6.5 }] as Disc[] },
};

function inSeg(x: number, y: number, s: Seg): boolean {
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy)));
  const px = s.ax + t * dx - x, py = s.ay + t * dy - y;
  return px * px + py * py <= s.r * s.r;
}
const inDisc = (x: number, y: number, d: Disc) => (x - d.x) ** 2 + (y - d.y) ** 2 <= d.r * d.r;

/** Coverage of each layer per pixel, size x size, from 4 x 4 samples per pixel. */
export function raster(size: number): { cream: Float32Array; ember: Float32Array } {
  const cream = new Float32Array(size * size), ember = new Float32Array(size * size);
  const k = 64 / size, n = 4;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let c = 0, e = 0;
    for (let sy = 0; sy < n; sy++) for (let sx = 0; sx < n; sx++) {
      const x = (px + (sx + 0.5) / n) * k, y = (py + (sy + 0.5) / n) * k;
      if (ROOFLINE.ember.discs.some((d) => inDisc(x, y, d))) e++;
      else if (ROOFLINE.cream.segs.some((s) => inSeg(x, y, s)) || ROOFLINE.cream.discs.some((d) => inDisc(x, y, d))) c++;
    }
    cream[py * size + px] = c / (n * n); ember[py * size + px] = e / (n * n);
  }
  return { cream, ember };
}

const hexRgb = (h: string): [number, number, number] => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

/** RGBA pixels, transparent background, anti-aliased edges. */
export function rgba(size: number): Uint8Array {
  const { cream, ember } = raster(size);
  const C = hexRgb(TOKENS.ink), E = hexRgb(TOKENS.accent);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const a = cream[i] + ember[i];
    if (a === 0) continue;
    const w = ember[i] / a;
    for (let ch = 0; ch < 3; ch++) out[i * 4 + ch] = Math.round(C[ch] * (1 - w) + E[ch] * w);
    out[i * 4 + 3] = Math.round(Math.min(1, a) * 255);
  }
  return out;
}

let crcTable: Uint32Array | null = null;
function crc32(buf: Uint8Array): number {
  if (!crcTable) { crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii');
  const body = Buffer.concat([head.subarray(4), Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head.subarray(0, 4), body, crc]);
}

/** A PNG of the mark (RGBA, transparent background). */
export function png(size = 128): Buffer {
  const px = rgba(size);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))]);
}

/** Unicode half blocks, 24-bit colour: `size` pixels wide, size/2 lines. A pixel is drawn when half covered or more. */
export function blocks(size = 24): string[] {
  const { cream, ember } = raster(size);
  const col = (i: number): string | null => (ember[i] >= 0.5 ? TOKENS.accent : cream[i] + ember[i] >= 0.5 ? TOKENS.ink : null);
  const sgr = (hex: string, bg = false) => { const [r, g, b] = hexRgb(hex); return `\x1b[${bg ? 48 : 38};2;${r};${g};${b}m`; };
  const lines: string[] = [];
  for (let y = 0; y < size; y += 2) {
    let s = '';
    for (let x = 0; x < size; x++) {
      const t = col(y * size + x), b = y + 1 < size ? col((y + 1) * size + x) : null;
      if (!t && !b) s += ' ';
      else if (t && !b) s += `${sgr(t)}▀\x1b[0m`;
      else if (!t && b) s += `${sgr(b)}▄\x1b[0m`;
      else if (t === b) s += `${sgr(t!)}█\x1b[0m`;
      else s += `${sgr(t!)}${sgr(b!, true)}▀\x1b[0m`;
    }
    lines.push(s.replace(/ +$/, ''));
  }
  return lines;
}

/** Kitty graphics protocol: PNG in 4096-byte base64 chunks, placed over `cols` x `rows` cells. */
export function kitty(cols: number, rows: number, size = 128): string {
  const b64 = png(size).toString('base64');
  let out = '';
  for (let i = 0; i < b64.length; i += 4096) {
    const part = b64.slice(i, i + 4096), more = i + 4096 < b64.length ? 1 : 0;
    out += i === 0 ? `\x1b_Ga=T,f=100,t=d,c=${cols},r=${rows},q=2,m=${more};${part}\x1b\\` : `\x1b_Gm=${more};${part}\x1b\\`;
  }
  return out;
}

/** iTerm2 inline image (OSC 1337), `cols` cells wide. */
export function iterm(cols: number, size = 128): string {
  const p = png(size);
  return `\x1b]1337;File=name=${Buffer.from('routerhouse.png').toString('base64')};size=${p.length};width=${cols};height=auto;preserveAspectRatio=1;inline=1:${p.toString('base64')}\x07`;
}

/** Sixel: three colours (transparent, cream, ember), `size` pixels square. */
export function sixel(size = 96): string {
  const { cream, ember } = raster(size);
  const idx = (i: number) => (ember[i] >= 0.5 ? 2 : cream[i] + ember[i] >= 0.5 ? 1 : 0);
  const pct = (h: string) => hexRgb(h).map((v) => Math.round((v / 255) * 100)).join(';');
  let out = `\x1bPq"1;1;${size};${size}#1;2;${pct(TOKENS.ink)}#2;2;${pct(TOKENS.accent)}`;
  for (let band = 0; band < size; band += 6) {
    for (const c of [1, 2]) {
      out += `#${c}`;
      let run = '', last = '', count = 0;
      const flush = () => { if (count) run += count > 3 ? `!${count}${last}` : last.repeat(count); count = 0; };
      for (let x = 0; x < size; x++) {
        let bits = 0;
        for (let k = 0; k < 6 && band + k < size; k++) if (idx((band + k) * size + x) === c) bits |= 1 << k;
        const ch = String.fromCharCode(63 + bits);
        if (ch === last) count++; else { flush(); last = ch; count = 1; }
      }
      flush();
      out += `${run}$`;
    }
    out += '-';
  }
  return `${out}\x1b\\`;
}

export type LogoMode = 'kitty' | 'iterm' | 'sixel' | 'blocks' | 'text';

/** Which way this terminal can show the mark. Colour off (NO_COLOR, pipes, --json) is always text. */
export function logoMode(color: boolean, env: Record<string, string | undefined>): LogoMode | 'off' {
  const want = (env.ROUTERHOUSE_LOGO ?? '').toLowerCase();
  if (want === 'off') return 'off';
  if (!color) return 'text';
  if (['kitty', 'iterm', 'sixel', 'blocks', 'text'].includes(want)) return want as LogoMode;
  if (env.TMUX || (env.TERM ?? '').startsWith('screen')) return 'blocks'; // images need passthrough there
  if (env.KITTY_WINDOW_ID || env.TERM === 'xterm-kitty' || env.TERM_PROGRAM === 'ghostty' || env.TERM === 'xterm-ghostty') return 'kitty';
  if (env.TERM_PROGRAM === 'iTerm.app' || env.LC_TERMINAL === 'iTerm2' || env.TERM_PROGRAM === 'WezTerm') return 'iterm';
  if (env.TERM === 'foot' || (env.TERM ?? '').startsWith('foot-') || env.TERM === 'mlterm') return 'sixel';
  if (env.COLORTERM === 'truecolor' || env.COLORTERM === '24bit' || env.WT_SESSION || env.TERM_PROGRAM === 'vscode' || env.TERM_PROGRAM === 'Apple_Terminal' || /256color|truecolor|direct/.test(env.TERM ?? '')) return 'blocks';
  return 'text';
}

/** The image escape for an image mode (the terminal moves the cursor below it), sized `rows` cells high. */
export function logoImage(mode: 'kitty' | 'iterm' | 'sixel', rows = 8): string {
  if (mode === 'kitty') return kitty(rows * 2, rows);
  if (mode === 'iterm') return iterm(rows * 2);
  return sixel(rows * 16);
}
