// Checks the promise: for every family, every spot on the plane is covered by exactly one copy.
import { FAMILIES, normalise, prepare, search, neighbours, spread, colouring, apply, inside } from '../src/solver.js';
import { DOODLES } from '../src/doodles.js';
let bad = 0;
for (const name of (process.argv[2] || 'cat,elephant').split(',')) {
  const n = normalise(DOODLES[name][0].slice(0, -1)), rough = prepare(n.poly, 72), fine = prepare(n.poly, 144);
  for (const fam of FAMILIES) for (const r of search(fam, n.poly, rough, fine)) {
    const g = neighbours(fam, r.S.first.map(i => r.tile[i])), tiles = spread(g, h => Math.hypot(h[4], h[5]) < 7).map(t => r.tile.map(p => apply(t.g, p)));
    const box = tiles.map(t => [0, 1].map(q => [Math.min(...t.map(p => p[q])), Math.max(...t.map(p => p[q]))]));
    let wrong = 0, N = 3000, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { const x = rnd() * 4 - 2, y = rnd() * 4 - 2; let c = 0; tiles.forEach((t, k) => { const b = box[k]; if (x > b[0][0] && x < b[0][1] && y > b[1][0] && y < b[1][1] && inside(t, x, y)) c++; }); if (c !== 1) wrong++; }
    const col = colouring(fam, g, r.S.m.map(m => m / 40));
    if (wrong || !col) bad++;
    console.log(name, fam.id, wrong ? `${wrong} of ${N} spots wrong` : 'no gaps, no overlaps', `${col ? col.count : 'NO'} colours`);
  }
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
