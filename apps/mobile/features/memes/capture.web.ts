import type { RefObject } from 'react';
import { mediaUrl } from '@/services/api';
import type { Scene } from './capture';
import { textLines } from './layout';
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('The picture could not be loaded')); i.src = src; });
/** The browser preview draws the meme on a canvas, because browsers cannot take a picture of a page element. */
export async function capture(ref: RefObject<unknown>, { bg, layers, strokes, W, H }: Scene): Promise<string> {
  const k = 1080 / W, cv = document.createElement('canvas'); cv.width = 1080; cv.height = Math.round(H * k); const g = cv.getContext('2d')!; g.scale(k, k);
  g.drawImage(await load(bg.remote ? `${mediaUrl(bg.uri)}?canvas` : bg.uri), 0, 0, W, H);
  const art = [...(ref.current as HTMLElement).querySelectorAll('svg')].filter((s) => s.getAttribute('viewBox') === '0 0 100 100'); let n = 0;
  for (const l of layers) {
    g.save(); g.translate(l.x * W, l.y * H); g.rotate((l.rot * Math.PI) / 180);
    if (l.kind === 'text') { const t = textLines(l, W); g.font = `${t.size}px Jakarta-ExtraBold`; g.textAlign = 'center'; g.lineJoin = 'round'; t.lines.forEach((line, i) => { const y = t.size * 0.98 + i * t.lh - t.h / 2; if (l.outline) { g.strokeStyle = t.outline; g.lineWidth = t.size * 0.2; g.strokeText(line, 0, y); } g.fillStyle = l.color; g.fillText(line, 0, y); }); }
    else { const svg = art[n++], size = W * 0.24 * l.scale; if (svg) { const c = svg.cloneNode(true) as SVGElement; c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '400'); c.setAttribute('height', '400'); g.drawImage(await load(`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(c))}`), -size / 2, -size / 2, size, size); } }
    g.restore();
  }
  g.scale(W / 1000, W / 1000); g.lineCap = g.lineJoin = 'round'; for (const s of strokes) { g.strokeStyle = s.color; g.lineWidth = s.width; g.stroke(new Path2D(s.d)); }
  return cv.toDataURL('image/jpeg', 0.92);
}
