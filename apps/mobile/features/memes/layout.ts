import type { Layer } from './drafts';
export function wrap(text: string, max: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) { let cur = ''; for (let word of para.split(/\s+/)) { while (word.length > max) { if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, max)); word = word.slice(max); } if (cur && cur.length + word.length + 1 > max) { out.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word; } out.push(cur); }
  return out;
}
/** Sizes shared by the editor and the web exporter, so both draw the same picture. */
export function textLines(l: Layer, canvas: number) {
  const size = canvas * 0.068 * l.scale, w = canvas * l.w * Math.max(1, l.scale), lines = wrap(l.caps ? l.value.toUpperCase() : l.value, Math.max(4, Math.floor(w / (size * 0.62)))), lh = size * 1.1;
  return { size, w, lh, lines, h: lines.length * lh + size * 0.35, outline: /^#(0|1)/.test(l.color) ? '#ffffff' : '#0A0A10' };
}
