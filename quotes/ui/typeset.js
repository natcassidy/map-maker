/* Sets typed or pasted words as a clean page: for a quote whose source is ugly, or was only ever spoken. It knows where every word is, so nothing has to be read back. */
import { paragraphs } from './words.js';

export const FACES = { book: ['Book', '"Source Serif 4", serif', '700', 1.5], type: ['Typewriter', '"Courier Prime", monospace', '700', 1.42], plain: ['Plain', 'Montserrat, sans-serif', '700', 1.5] };
const W = 3000, Z = W / 1000; /* pixels across, and for each step of the page's own measures */

/* o: { title, words, source, face } -> { canvas, lines } */
export async function typeset({ title, words, source, face }) {
  const [, family, heavy, lead] = FACES[face] || FACES.book, body = String(words || '').replace(/\r/g, '').trim(), n = body.length, size = n < 160 ? 58 : n < 420 ? 44 : n < 1100 ? 33 : 26, weight = face === 'plain' ? '600' : '400', left = 110, right = 890;
  await Promise.all([`${weight} 40px ${family}`, `${heavy} 40px ${family}`].map((f) => document.fonts.load(f, body.slice(0, 200) + 'Aa')));
  const c = document.createElement('canvas'), x = c.getContext('2d'), lines = [], parts = []; let y = 120; x.textRendering = 'geometricPrecision';
  const set = (text, px, w, style) => { /* fills lines one word after another */
    const font = `${w} ${px * Z}px ${family}`; x.font = font; const gap = x.measureText(' ').width / Z; text.split('\n').forEach((row) => {
      if (!row.trim()) { y += px * .75; return; } let at = left, line = []; const end = () => { if (!line.length) return; const base = y + px * .82; lines.push({ x0: line[0][0], x1: line[line.length - 1][1], y0: base - px * .76, y1: base + px * .24, w: line }); parts.push([font, style, base, line]); y += px * lead; line = []; at = left; };
      row.trim().split(/\s+/).forEach((word) => { const wide = x.measureText(word).width / Z; if (line.length && at + wide > right) end(); line.push([at, at + wide, word]); at += wide + gap; }); end(); y += px * .5;
    });
  };
  if (title && title.trim()) { set(title.trim(), size * 1.35, heavy, '#14110D'); y += size * .7; } set(body, size, weight, '#1B1713'); if (source && source.trim()) { y += size * .6; set(source.trim(), Math.max(22, size * .62), weight, '#5A5248'); }
  const high = Math.max(y + 90, title || n > 420 ? 1050 : 560), down = Math.max(0, (high - y - 90) * (n > 420 ? 0 : .42)); c.width = W; c.height = Math.round(high * Z); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.textBaseline = 'alphabetic'; x.textRendering = 'geometricPrecision'; lines.forEach((l) => { l.y0 += down; l.y1 += down; });
  let k = 11; const wob = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - .5; }; parts.forEach(([font, style, base, line]) => { x.font = font; x.fillStyle = style; line.forEach((w) => { x.globalAlpha = face === 'type' ? .9 + .1 * wob() : 1; x.fillText(w[2], w[0] * Z, (base + down + (face === 'type' ? wob() * .9 : 0)) * Z); }); }); x.globalAlpha = 1;
  return { canvas: c, lines: paragraphs(lines) };
}
