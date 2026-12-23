// Works out the fits for the sample doodles ahead of time, so they show at once.
// node tools/pick.mjs            writes src/picks.js
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { writeFileSync } from 'fs';
import { FAMILIES, normalise, prepare, search, score, firmer } from '../src/solver.js';
import { outlineOf } from '../src/outline.js';
import { DOODLES } from '../src/doodles.js';
const names = Object.keys(DOODLES);
if (isMainThread) {
  const all = {}; let left = 4;
  for (let w = 0; w < 4; w++) new Worker(new URL(import.meta.url), { workerData: names.filter((_, i) => i % 4 === w) })
    .on('message', ([n, r]) => { all[n] = r; console.log(n, r.map(x => x.fam + ' ' + x.score).join('  ')); })
    .on('exit', () => { if (!--left) writeFileSync('src/picks.js', '// Made by tools/pick.mjs\nexport const PICKS = ' + JSON.stringify(Object.fromEntries(names.map(n => [n, all[n]]))) + ';\n'); });
} else for (const name of workerData) {
  const o = outlineOf(DOODLES[name]), n = normalise(o.outline), stiff = firmer(o.lines.flat().map(p => [(p[0] - n.cx) * n.s, (p[1] - n.cy) * n.s]));
  const rough = prepare(n.poly, 72, stiff), fine = prepare(n.poly, 144, stiff);
  const r = FAMILIES.flatMap(f => search(f, n.poly, rough, fine)).map(r => ({ fam: r.fam, cuts: r.cuts.map(c => Math.round(c)), phi: +r.phi.toFixed(4), score: +score(r).toFixed(4) }));
  parentPort.postMessage([name, r.sort((a, b) => a.score - b.score).slice(0, 8)]);
}
