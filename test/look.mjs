// Draws the fits for the sample doodles to an SVG, for looking at.
import { score, firmer, fit, FAMILIES, normalise, prepare, search, neighbours, spread, colouring, apply, carry, overlap, inside } from '../src/solver.js';
import { DOODLES } from '../src/doodles.js';
import { outlineOf } from '../src/outline.js';
import { PICKS } from '../src/picks.js';
import { writeFileSync } from 'fs';
const ring = (n, f) => [Array.from({ length: n + 1 }, (_, i) => { const a = i % n / n * 2 * Math.PI, r = f(i % n, a); return [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; })];
const thick = (pts, w) => { const L = [], R = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], h = Math.hypot(b[0] - a[0], b[1] - a[1]), x = -(b[1] - a[1]) / h * w, y = (b[0] - a[0]) / h * w; L.push([p[0] + x, p[1] + y]); R.unshift([p[0] - x, p[1] - y]); }); return [[...L, ...R, L[0]]]; };
const ODD = {
  circle: ring(60, () => 150), star: ring(10, i => i % 2 ? 60 : 160), square: [[[60, 60], [340, 60], [340, 340], [60, 340], [60, 60]]], sun: ring(36, i => i % 3 ? 90 : 170),
  spiral: thick(Array.from({ length: 60 }, (_, i) => [200 + (30 + i * 2.3) * Math.cos(i / 6), 200 + (30 + i * 2.3) * Math.sin(i / 6)]), 14),
  man: [[[185, 100], [170, 70], [200, 40], [230, 70], [215, 100], [215, 130], [330, 120], [330, 145], [215, 165], [215, 230], [280, 350], [255, 360], [200, 255], [145, 360], [120, 350], [185, 230], [185, 165], [70, 145], [70, 120], [185, 130], [185, 100]]],
};
const names = (process.argv[2] || Object.keys(DOODLES).join()).split(',');
let out = '', row = 0;
for (const name of names) {
  const [o, ...det] = DOODLES[name] || ODD[name];
  const t0 = Date.now(), sh = outlineOf([o, ...det]), n = normalise(sh.outline), inner = sh.lines.map(l => l.map(p => [(p[0] - n.cx) * n.s, (p[1] - n.cy) * n.s]));
  const stiff = firmer(inner.flat()), rough = prepare(n.poly, 72, stiff), fine = prepare(n.poly, 144, stiff);
  // Sample doodles use the stored picks; anything else is searched here.
  const all = PICKS[name] ? PICKS[name].map(w => fit(FAMILIES.find(f => f.id === w.fam), fine, w.cuts, w.phi, 40)) : FAMILIES.flatMap(f => search(f, n.poly, rough, fine)).sort((a, b) => score(a) - score(b));
  console.log(name, Date.now() - t0, 'ms', all.slice(0, 6).map(r => `${r.fam} ${score(r).toFixed(3)} ${(100 * overlap(r.S.rest, r.tile)).toFixed(0)}%`).join(' | '));
  const path = (p, c = true) => 'M' + p.map(q => q.map(v => v.toFixed(3)).join()).join('L') + (c ? 'Z' : '');
  out += `<g transform="translate(150 ${row * 300 + 150}) scale(110)"><path d="${path(n.poly)}" fill="#fff" stroke="#000" stroke-width=".02"/>${inner.map(l => `<path d="${path(l, false)}" fill="none" stroke="#000" stroke-width=".02"/>`).join('')}</g>`;
  all.slice(0, 4).forEach((r, k) => {
    const fam = FAMILIES.find(f => f.id === r.fam), C = r.S.first.map(i => r.tile[i]), g = neighbours(fam, C), lens = r.S.m.map(m => m / 40), col = colouring(fam, g, lens);
    const c0 = [0, 1].map(q => r.tile.reduce((s, p) => s + p[q], 0) / r.tile.length);
    const tiles = spread(g, h => { const p = apply(h, c0); return Math.abs(p[0] - c0[0]) < 2.6 && Math.abs(p[1] - c0[1]) < 2.6; });
    const d2 = inner.map(l => l.filter(p => inside(n.poly, ...p)).map(p => carry(r.S.rest, r.tile, p)));
    tiles[0].c = [0, 1, 2, 3];
    tiles.forEach((t, i) => { if (i && col) t.c = col.act[t.edge].map(v => tiles[t.from].c[v]); });
    out += `<svg x="${300 + k * 300}" y="${row * 300}" width="295" height="295" viewBox="${c0[0] - 1.9} ${c0[1] - 1.9} 3.8 3.8"><rect x="-9" y="-9" width="20" height="20" fill="#000"/>` + tiles.map(t => `<g><path d="${path(r.tile.map(p => apply(t.g, p)))}" fill="${['#f0533a', '#ffd9c9', '#1f7a8c', '#f2b632'][col ? t.c[0] : 0]}" stroke="#111" stroke-width=".02"/>${d2.map(l => `<path d="${path(l.map(p => apply(t.g, p)), false)}" fill="none" stroke="#111" stroke-width=".02"/>`).join('')}</g>`).join('') + '</svg>';
  });
  row++;
}
writeFileSync((process.argv[3] || '/tmp/look') + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="${row * 300}"><rect width="100%" height="100%" fill="#fff"/>${out}</svg>`);
