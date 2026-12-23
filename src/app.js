const $ = id => document.getElementById(id), TAU = 2 * Math.PI;
const INKS = [
  { c: ['#f0533a', '#ffd9c9', '#1f7a8c', '#f2b632'], line: '#14242b', gap: '#14242b' },
  { c: ['#ffc83d', '#ff8fa3', '#fff3d6', '#7cc6b8'], line: '#4a1942', gap: '#4a1942' },
  { c: ['#8ecae6', '#f7f4ea', '#3f8fc4', '#ffb703'], line: '#0b2a4a', gap: '#0b2a4a' },
  { c: ['#b7d968', '#f4f1c9', '#4f9d69', '#ff8c61'], line: '#17301f', gap: '#17301f' },
  { c: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'], line: '#111111', gap: '#c9d3d6', name: 'Blank, to colour in' },
];
const plane = $('plane'), pad = $('pad'), px = plane.getContext('2d'), dx = pad.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let strokes = [], shape = null, ways = [], chosen = -1, fitNow = null, inks = INKS[0], mode = 'draw';
let bend01 = 1, grown = 1e9, zoom = 1, pan = [0, 0], anim = null, workers = [], dirty = true, sample = '';

// ---------- from strokes to a shape ----------
function readShape() {
  const o = outlineOf(strokes);
  if (!o) return null;
  const n = normalise(o.outline), to = p => [(p[0] - n.cx) * n.s, (p[1] - n.cy) * n.s];
  return { n, poly: n.poly, inner: o.lines.map(l => l.map(to)), others: o.others };
}
const prepFine = s => prepare(s.poly, 144, firmer(s.inner.flat()));

// Everything needed to draw one way of tiling the shape.
function build(way, s = shape) {
  const fam = FAMILIES.find(f => f.id === way.fam);
  const r = fit(fam, s.fine ||= prepFine(s), way.cuts, way.phi, 40);
  if (!r) return null;
  const f = { way, fam, S: r.S, u: r.u };
  return dress(f, r.tile, s);
}
function dress(f, tile, s = shape) {
  const { S, fam } = f, rest = S.rest;
  f.tile = tile;
  f.toTile = align(rest, tile);
  f.loose = rest.map(p => apply(f.toTile, p));
  f.gens = neighbours(fam, S.first.map(i => tile[i]));
  f.col ||= colouring(fam, f.gens, S.m.map(m => m / 40)) || { count: 1, act: S.m.map(() => [0, 1, 2, 3]) };
  f.mid = [0, 1].map(q => tile.reduce((t, p) => t + p[q], 0) / tile.length);
  f.reach = Math.max(...tile.map(p => Math.hypot(p[0] - f.mid[0], p[1] - f.mid[1])));
  f.inner = s.inner.map(l => l.map(p => ({ a: apply(f.toTile, p), b: carry(rest, tile, p) })));
  f.tiles = null; f.flipped = S.fam.flips;
  return f;
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function layTiles(f, w, h) {   // w, h in tile units, half sizes around the middle
  const c = f.mid, m = f.reach + 0.05;
  const t = spread(f.gens, g => { const p = apply(g, c); return Math.abs(p[0] - c[0]) < w + m && Math.abs(p[1] - c[1]) < h + m; }, 3000);
  t[0].c = [0, 1, 2, 3];
  for (let i = 1; i < t.length; i++) t[i].c = f.col.act[t[i].edge].map(v => t[t[i].from].c[v]);
  return t;
}

// ---------- drawing ----------
// The tile keeps the pose of the doodle: undo the turn that the fit gave it.
const upright = f => { const [a, b, c, d] = f.toTile, m = f.mid; return [a, c, b, d, -(a * m[0] + c * m[1]), -(b * m[0] + d * m[1])]; };

function paths(f, t) {
  const o = new Path2D(), l = new Path2D();
  f.tile.forEach((p, i) => { const q = mix(f.loose[i], p, t); i ? o.lineTo(q[0], q[1]) : o.moveTo(q[0], q[1]); });
  o.closePath();
  for (const s of f.inner) s.forEach((p, i) => { const q = mix(p.a, p.b, t); i ? l.lineTo(q[0], q[1]) : l.moveTo(q[0], q[1]); });
  return [o, l];
}
function paint(ctx, f, tiles, view, t, colours, limit = 1e9) {
  const [outline, lines] = paths(f, t), up = upright(f);
  ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = colours.line;
  for (const k of tiles) {
    let s = Math.max(0, Math.min(1, limit - k.ring)); if (!s) continue;
    const g = mul(up, k.g), c = apply(g, f.mid), e = 1 - (1 - s) ** 3;
    ctx.setTransform(view.s, 0, 0, view.s, view.x, view.y);
    if (e < 1) { ctx.translate(c[0], c[1]); ctx.scale(e, e); ctx.translate(-c[0], -c[1]); }
    ctx.transform(g[0], g[2], g[1], g[3], g[4], g[5]);
    ctx.fillStyle = colours.c[k.c[0]]; ctx.fill(outline);
    ctx.lineWidth = 0.028; ctx.stroke(outline);
    ctx.lineWidth = 0.026; ctx.stroke(lines);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function viewNow() {
  const r = devicePixelRatio || 1, W = plane.width, H = plane.height, left = innerWidth > 760 ? 372 * r : 0;
  return { s: Math.min(W - left, H) / 4.3 * zoom, x: left + (W - left) / 2 + pan[0] * r, y: H / 2 + pan[1] * r, W, H, left };
}
function drawPlane() {
  const v = viewNow(); px.setTransform(1, 0, 0, 1, 0, 0); px.fillStyle = inks.gap; px.fillRect(0, 0, v.W, v.H);
  if (!fitNow) return;
  const f = fitNow, w = Math.max(v.x, v.W - v.x) / v.s, h = Math.max(v.y, v.H - v.y) / v.s, d = Math.hypot(w, h);
  if (!f.tiles || f.need < d) { f.need = d * 1.15; f.tiles = layTiles(f, f.need, f.need); }
  const up = upright(f), pad = f.reach * 1.3;
  const seen = f.tiles.filter(k => { const c = apply(up, apply(k.g, f.mid)); const X = c[0] * v.s + v.x, Y = c[1] * v.s + v.y, m = pad * v.s; return X > v.left - m && X < v.W + m && Y > -m && Y < v.H + m; });
  paint(px, f, seen, v, bend01, inks, grown);
}
function drawPad() {
  dx.setTransform(2, 0, 0, 2, 0, 0); dx.clearRect(0, 0, 400, 400); dx.lineJoin = dx.lineCap = 'round';
  const line = (pts, close) => { dx.beginPath(); pts.forEach((p, i) => i ? dx.lineTo(p[0], p[1]) : dx.moveTo(p[0], p[1])); if (close) dx.closePath(); };
  if (mode === 'push' && fitNow) {
    const f = fitNow, n = shape.n, b = f.toPad;
    const at = p => { const q = apply(b, p); return [q[0] / n.s + n.cx, q[1] / n.s + n.cy]; };
    line(f.tile.map(at), true); dx.fillStyle = inks.c[0]; dx.fill(); dx.strokeStyle = '#14242b'; dx.lineWidth = 5; dx.stroke();
    dx.lineWidth = 4; for (const s of f.inner) { line(s.map(p => at(p.b))); dx.stroke(); }
    line(f.S.rest.map(p => [p[0] / n.s + n.cx, p[1] / n.s + n.cy]), true); dx.setLineDash([2, 8]); dx.lineWidth = 3; dx.strokeStyle = '#46565d'; dx.stroke(); dx.setLineDash([]);
    dx.fillStyle = '#fff'; dx.strokeStyle = '#14242b'; dx.lineWidth = 3;
    for (const p of f.S.pins) { const q = at(f.tile[p.i]); dx.beginPath(); dx.arc(q[0], q[1], 7, 0, TAU); dx.fill(); dx.stroke(); }
  } else {
    dx.strokeStyle = '#14242b'; dx.lineWidth = 5;
    for (const s of strokes) { line(s.length > 1 ? s : [s[0], s[0]]); dx.stroke(); }
  }
  $('hint').hidden = strokes.length > 0;
}
function frame(now) {
  if (anim && anim(now)) anim = null;
  if (anim) dirty = true;
  if (dirty) { dirty = false; drawPlane(); }
  requestAnimationFrame(frame);
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
// Copies spread out as the raw doodle, then bend until the gaps close.
function play(full = true) {
  if (calm) { bend01 = 1; grown = 1e9; $('bend').value = 1; dirty = true; return; }
  let t0; const spreadMs = full ? 1300 : 0;
  bend01 = 0; grown = full ? 1 : 1e9; dirty = true;
  anim = now => {
    t0 ??= now; const t = now - t0;
    grown = t < spreadMs ? 1 + t / spreadMs * 9 : 1e9;
    bend01 = ease(Math.max(0, Math.min(1, (t - spreadMs - 250) / 1100)));
    $('bend').value = bend01;
    return t > spreadMs + 1350;
  };
}

// ---------- choosing a way ----------
function show(i, how = 'bend') {
  const f = build(ways[i]); if (!f) return;
  chosen = i; fitNow = f;
  f.toPad = align(f.tile, f.S.rest);
  pan = [0, 0];
  if (how === 'still') { anim = null; bend01 = 1; grown = 1e9; $('bend').value = 1; } else play(how === 'full');
  dirty = true; drawPad(); tell();
  [...$('ways').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
}
function tell() {
  if (!fitNow) return;
  const p = Math.round(100 * overlap(fitNow.S.rest, fitNow.tile));
  $('say').textContent = `The tile and your doodle overlap ${p}%. Copies go together by ${fitNow.fam.how}.` + (shape.others ? ' I used the biggest shape on the pad.' : '');
}
function showWays() {
  const box = $('ways'); box.textContent = '';
  ways.forEach((w, i) => {
    const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 150;
    b.setAttribute('aria-label', `Way ${i + 1}: ${FAMILIES.find(f => f.id === w.fam).how}`); b.setAttribute('aria-pressed', i === chosen);
    const f = build(w); if (!f) return;
    const x = c.getContext('2d'); paint(x, f, layTiles(f, 2.2, 2.2), { s: 50, x: 75, y: 75 }, 1, inks);
    b.append(c); b.onclick = () => show(i); box.append(b);
  });
}

// ---------- searching ----------
function stop() { workers.forEach(w => w.terminate()); workers = []; }
function hunt() {
  stop(); ways = []; chosen = -1; $('ways').textContent = '';
  const s = shape, all = [], n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4)));
  // Slowest families first, dealt out so the workers finish together.
  const order = ['IH4', 'IH6', 'IH5', 'IH7', 'IH21', 'IH21b', 'IH1', 'IH3', 'IH2', 'IH28'], jobs = Array.from({ length: n }, () => []);
  order.forEach((id, i) => jobs[i % n].push(id));
  let done = 0, best = Infinity;
  $('say').textContent = 'Trying ways to fit it: 0 of 10.';
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  for (const fams of jobs) {
    const w = new Worker(url); workers.push(w);
    w.onmessage = ({ data }) => {
      if (s !== shape) return;
      all.push(...data.found); done++;
      all.sort((a, b) => a.score - b.score);
      ways = all.slice(0, 8);
      if (done === 10) {
        stop(); URL.revokeObjectURL(url);
        if (!ways.length) { $('say').textContent = 'I could not find a clean fit for that one. A rounder, chunkier shape will work.'; return; }
        chosen = 0; showWays(); show(0, 'full'); return;
      }
      if (all.length && all[0].score < best) { best = all[0].score; show(0, 'still'); }
      $('say').textContent = `Trying ways to fit it: ${done} of 10.`;
    };
    w.postMessage({ fams, outline: s.poly, inner: s.inner.flat() });
  }
}
let timer;
function changed(now) {
  clearTimeout(timer); drawPad(); sample = '';
  timer = setTimeout(() => {
    const old = shape, next = readShape();
    if (!next) { stop(); shape = null; ways = []; fitNow = null; $('ways').textContent = ''; dirty = true; $('say').textContent = strokes.length ? 'That is only a small mark so far. Draw a bigger closed shape.' : ''; return; }
    if (old && ways.length && !workers.length && Math.abs(old.n.s - next.n.s) < 0.002 * old.n.s && overlap(old.poly, next.poly) > 0.985) {   // only the inside changed
      old.inner = next.inner; old.others = next.others; dress(fitNow, fitNow.tile); dirty = true; showWays(); return;
    }
    shape = next; hunt();
  }, now ? 0 : 450);
}
function load(name, how = 'full') {
  stop(); clearTimeout(timer); setMode('draw'); sample = name;
  strokes = DOODLES[name].map(s => s.map(p => p.slice())); shape = readShape(); ways = PICKS[name].slice(); chosen = 0;
  showWays(); show(0, how);
}

// ---------- pad ----------
const padPoint = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * 400 / r.width, (e.clientY - r.top) * 400 / r.height].map(v => Math.max(2, Math.min(398, v))); };
function setMode(m) {
  if (m === 'push' && !fitNow) return;
  mode = m; $('draw').setAttribute('aria-pressed', m === 'draw'); $('push').setAttribute('aria-pressed', m === 'push');
  pad.style.cursor = m === 'draw' ? 'crosshair' : 'grab';
  if (m === 'push') { stop(); anim = null; bend01 = 1; grown = 1e9; $('bend').value = 1; dirty = true; $('say').textContent = 'Drag the edge. The matching edge moves too, so the gaps stay closed.'; }
  drawPad();
}
let pen = null, held = null;
const toTileSpace = p => { const n = shape.n, g = fitNow.toPad, q = [(p[0] - n.cx) * n.s - g[4], (p[1] - n.cy) * n.s - g[5]]; return [g[0] * q[0] + g[2] * q[1], g[1] * q[0] + g[3] * q[1]]; };
pad.onpointerdown = e => {
  pad.setPointerCapture(e.pointerId); const p = padPoint(e);
  if (mode === 'draw') { if (sample) { strokes = strokes.slice(); } clearTimeout(timer); pen = [p]; strokes.push(pen); drawPad(); return; }
  const q = toTileSpace(p), N = fitNow.tile.length; let i = 0, d = 9;
  fitNow.tile.forEach((t, k) => { const e = Math.hypot(t[0] - q[0], t[1] - q[1]); if (e < d) { d = e; i = k; } });
  if (d > 0.2) return;
  const near = fitNow.S.pins.find(k => Math.min((k.i - i + N) % N, (i - k.i + N) % N) < 6);
  held = near || { i, at: fitNow.tile[i].slice() };
};
pad.onpointermove = e => {
  if (pen) { for (const c of e.getCoalescedEvents?.() || [e]) { const p = padPoint(c), l = pen[pen.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2) pen.push(p); } drawPad(); return; }
  if (!held) return;
  const f = fitNow, S = f.S, old = held.at, had = S.pins;
  held.at = toTileSpace(padPoint(e));
  pin(S, had.includes(held) ? had : [...had, held]);
  const r = bend(S, f.way.phi, 6, f.u);
  if (!isSimple(r.tile)) { held.at = old; pin(S, had); return; }
  f.u = r.u; dress(f, r.tile); dirty = true; drawPad();
};
pad.onpointerup = pad.onpointercancel = () => {
  if (pen) { pen = null; changed(); }
  if (held) { held = null; tell(); }
};
function repin(pins) {
  const f = fitNow; pins = pins.filter(k => k.i < f.tile.length); if (!pins.length) return;
  pin(f.S, pins); const r = bend(f.S, f.way.phi, 40, f.u);
  if (!isSimple(r.tile)) { pin(f.S, []); return; }
  f.u = r.u; dress(f, r.tile); tell();
}
$('draw').onclick = () => setMode('draw');
$('push').onclick = () => setMode('push');
$('undo').onclick = () => {
  if (mode === 'push' && fitNow) {
    const f = fitNow; if (!f.S.pins.length) return;
    pin(f.S, f.S.pins.slice(0, -1)); const r = bend(f.S, f.way.phi, 40); f.u = r.u; dress(f, r.tile); dirty = true; drawPad(); tell(); return;
  }
  strokes.pop(); changed(true);
};
$('clear').onclick = () => { setMode('draw'); strokes = []; changed(true); };

// ---------- plane ----------
const touch = new Map(); let gap0 = 0;
plane.onpointerdown = e => { plane.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); };
plane.onpointermove = e => {
  const a = touch.get(e.pointerId); if (!a) return;
  if (touch.size === 1) { pan = [pan[0] + e.clientX - a[0], pan[1] + e.clientY - a[1]]; }
  touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 2) { const [p, q] = [...touch.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap0) setZoom(zoom * d / gap0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); gap0 = d; }
  dirty = true;
};
plane.onpointerup = plane.onpointercancel = e => { touch.delete(e.pointerId); gap0 = 0; };
function setZoom(z, X, Y) {
  z = Math.max(0.3, Math.min(4, z)); const r = devicePixelRatio || 1, v = viewNow(), k = z / zoom, b = plane.getBoundingClientRect();
  const ox = (v.x / r - pan[0]), oy = (v.y / r - pan[1]), mx = X - b.left - ox, my = Y - b.top - oy;
  pan = [mx - (mx - pan[0]) * k, my - (my - pan[1]) * k]; zoom = z; dirty = true;
}
plane.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
$('bend').oninput = e => { anim = null; grown = 1e9; bend01 = +e.target.value; dirty = true; };
function resize() { const r = devicePixelRatio || 1, b = plane.getBoundingClientRect(); plane.width = Math.round(b.width * r); plane.height = Math.round(b.height * r); dirty = true; }
addEventListener('resize', resize);

// ---------- samples, colours, saving ----------
for (const [name, s] of Object.entries(DOODLES)) {
  const b = document.createElement('button'); b.setAttribute('aria-label', name);
  b.innerHTML = `<svg viewBox="20 20 360 360" fill="none" stroke="#14242b" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"><path d="${s.map(l => 'M' + l.map(p => p.map(Math.round)).join('L')).join('')}"/></svg>`;
  b.onclick = () => load(name); $('samples').append(b);
}
INKS.forEach((k, i) => {
  const b = document.createElement('button'); b.setAttribute('aria-label', k.name || 'Colours ' + (i + 1)); b.title = k.name || ''; b.setAttribute('aria-pressed', !i);
  b.innerHTML = [k.c[0], k.c[1], k.c[2], k.line].map(c => `<i style="background:${c}"></i>`).join('');
  b.onclick = () => { inks = k; [...$('inks').children].forEach(o => o.setAttribute('aria-pressed', o === b)); dirty = true; drawPad(); if (ways.length && !workers.length) showWays(); };
  $('inks').append(b);
});
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$('png').onclick = () => {
  if (!fitNow) return; const [w, h] = $('size').value.split(',').map(Number), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), s = Math.min(w, h) / 4.3 * zoom, d = Math.hypot(w, h) / 2 / s; x.fillStyle = inks.gap; x.fillRect(0, 0, w, h);
  paint(x, fitNow, layTiles(fitNow, d, d), { s, x: w / 2, y: h / 2 }, bend01, inks); c.toBlob(b => save(b, 'tile-me-more.png'));
};
$('svg').onclick = () => {
  if (!fitNow) return; const f = fitNow, up = upright(f), n = v => +v.toFixed(2), P = (l, z) => 'M' + l.map(p => n(p[0] * 100) + ' ' + n(p[1] * 100)).join('L') + z;
  const body = P(f.tile.map((p, i) => mix(f.loose[i], p, bend01)), 'Z'), lines = f.inner.map(l => P(l.map(p => mix(p.a, p.b, bend01)), '')).join('');
  const uses = layTiles(f, 5, 5).map(k => { const g = mul(up, k.g); return `<g transform="matrix(${[g[0], g[2], g[1], g[3]].map(v => +v.toFixed(5))},${n(g[4] * 100)},${n(g[5] * 100)})"><use href="#t" fill="${inks.c[k.c[0]]}"/><use href="#l"/></g>`; }).join('');
  save(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-300 -300 600 600" stroke="${inks.line}" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"><defs><path id="t" d="${body}"/><path id="l" fill="none" d="${lines}"/></defs><rect x="-300" y="-300" width="600" height="600" fill="${inks.gap}" stroke="none"/>${uses}</svg>`], { type: 'image/svg+xml' }), 'tile-me-more.svg');
};
// The link holds the strokes and the chosen way: #strokes!family!cuts!angle!pushes
const DIG = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const thin = s => { const keep = [s[0]]; let a = 0; for (let i = 2; i < s.length; i++) { const p = s[a], q = s[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let far = 0; for (let k = a + 1; k < i; k++) far = Math.max(far, Math.abs((q[0] - p[0]) * (s[k][1] - p[1]) - (q[1] - p[1]) * (s[k][0] - p[0])) / l); if (far > 0.8) { a = i - 1; keep.push(s[a]); } } keep.push(s[s.length - 1]); return keep; };
const two = v => DIG[v >> 6] + DIG[v & 63];
function pack() { return strokes.map(s => thin(s).map(p => two(Math.round(p[0])) + two(Math.round(p[1]))).join('')).join('.') + '!' + (chosen >= 0 ? [ways[chosen].fam, ways[chosen].cuts.map(c => Math.round(c)).join('.'), ways[chosen].phi.toFixed(3), fitNow.S.pins.map(k => [k.i, ...k.at.map(v => v.toFixed(3))].join('_')).join('~')].join('!') : ''); }
function unpack(h) {
  const [s, fam, cuts, phi, pins = ''] = h.split('!');
  const st = s.split('.').map(t => { const o = []; for (let i = 0; i + 3 < t.length; i += 4) { const v = [0, 2].map(q => DIG.indexOf(t[i + q]) * 64 + DIG.indexOf(t[i + q + 1])); if (v.some(x => !(x >= 0 && x <= 400))) return []; o.push(v); } return o; }).filter(t => t.length > 1).slice(0, 200);
  const f = FAMILIES.find(f => f.id === fam), c = (cuts || '').split('.').map(Number);
  const run = c.map((v, i) => ((c[(i + 1) % c.length] - v) % 144 + 144) % 144);
  const ok = f && c.length === f.n && c.every(Number.isFinite) && run.every(r => r >= 1) && run.reduce((a, b) => a + b, 0) === 144;
  const held = pins.split('~').map(k => k.split('_').map(Number)).filter(k => k.length === 3 && k.every(Number.isFinite) && k[0] >= 0 && k[0] % 1 === 0).slice(0, 40).map(([i, x, y]) => ({ i, at: [x, y] }));
  return { st, held, way: ok ? { fam, cuts: c, phi: +phi || 0, score: 0 } : null };
}
$('link').onclick = async () => {
  if (!strokes.length) return; const url = location.href.split('#')[0] + '#' + pack(); history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); $('say').textContent = 'Link copied. It holds your doodle, so nothing is uploaded.'; } catch { $('say').textContent = 'The link is in your address bar now.'; }
};

resize();
const shared = location.hash.length > 5 ? unpack(location.hash.slice(1)) : null;
if (shared && shared.st.length) {
  strokes = shared.st; shape = readShape();
  if (shape && shared.way && build(shared.way)) { ways = [shared.way]; chosen = 0; showWays(); show(0, 'full'); repin(shared.held); } else if (shape) hunt(); else load('cat');
} else load('cat');
requestAnimationFrame(frame);
