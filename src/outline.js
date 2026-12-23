// Turns pen strokes on a 400 x 400 pad into one closed outline plus inside lines.
const SIZE = 400, PEN = 4;

function ink(strokes) {
  const m = new Uint8Array(SIZE * SIZE);
  const dot = (x, y) => { for (let j = -PEN; j <= PEN; j++) for (let i = -PEN; i <= PEN; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (i * i + j * j <= PEN * PEN + 1 && X > 0 && Y > 0 && X < SIZE - 1 && Y < SIZE - 1) m[Y * SIZE + X] = 1; } };
  for (const s of strokes) for (let k = 0; k < s.length; k++) {
    const a = s[k], b = s[Math.min(k + 1, s.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let i = 0; i < n; i++) dot(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
  }
  return m;
}
// Marks everything reachable from `from` where m has the value v.
function flood(m, from, v, out, mark) {
  const st = [from]; let n = 0; out[from] = mark;
  while (st.length) { const p = st.pop(); n++; const x = p % SIZE, y = (p - x) / SIZE; for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < SIZE - 1], [p - SIZE, y > 0], [p + SIZE, y < SIZE - 1]]) if (ok && !out[q] && m[q] === v) { out[q] = mark; st.push(q); } }
  return n;
}
function solid(strokes) {
  const m = ink(strokes), out = new Uint8Array(SIZE * SIZE); flood(m, 0, 0, out, 1);
  let holes = 0; const room = new Uint8Array(m.length), all = new Uint8Array(m.length).fill(1);
  for (let i = 0; i < m.length; i++) { if (!out[i] && !m[i]) holes++; room[i] = out[i] ? 0 : 1; }
  // Peel in to the middle of the pen line. Bare lines, such as stick legs,
  // would vanish, so any long enough to be a limb are put back.
  const peel = grow(out, all, PEN), core = room.map((v, i) => v && !peel[i] ? 1 : 0), open = grow(core, room, PEN + 3);
  const bare = room.map((v, i) => v && !open[i] ? 1 : 0), seen = new Uint8Array(m.length), limb = new Uint8Array(m.length);
  let k = 0; const size = [0];
  for (let i = 0; i < m.length && k < 250; i++) if (bare[i] && !seen[i]) size.push(flood(bare, i, 1, seen, ++k));
  for (let i = 0; i < m.length; i++) if (seen[i] && size[seen[i]] > 260) limb[i] = 1;
  const put = grow(limb, room, 2 * PEN);
  return { m: core.map((v, i) => v | put[i]), holes };
}
function grow(m, room, steps) {
  let a = m;
  for (let s = 0; s < steps; s++) {
    const b = a.slice(), near = s % 3 === 1 ? [1, -1, SIZE, -SIZE, SIZE + 1, SIZE - 1, -SIZE + 1, -SIZE - 1] : [1, -1, SIZE, -SIZE];
    for (let i = SIZE; i < a.length - SIZE; i++) if (!a[i] && room[i]) for (const d of near) if (a[i + d]) { b[i] = 1; break; }
    a = b;
  }
  return a;
}

export function outlineOf(strokes) {
  strokes = strokes.filter(s => s.length > 1);
  if (!strokes.length) return null;
  let { m, holes } = solid(strokes);
  if (holes < 1500) {                      // nothing closed yet: join the ends of the longest line
    const len = s => s.reduce((t, p, i) => i ? t + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0, 0);
    const big = strokes.reduce((a, b) => len(b) > len(a) ? b : a);
    ({ m, holes } = solid([...strokes, [big[big.length - 1], big[0]]]));
  }
  const lab = new Uint8Array(SIZE * SIZE); let best = 0, size = 0, k = 0, others = 0;
  for (let i = 0; i < m.length && k < 250; i++) if (m[i] && !lab[i]) { const n = flood(m, i, 1, lab, ++k); others++; if (n > size) { size = n; best = k; } }
  if (size < 1200) return null;
  // Walk round the pixel edges, keeping the shape on the right.
  const on = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && lab[y * SIZE + x] === best;
  const s0 = lab.indexOf(best), sx = s0 % SIZE, sy = (s0 - sx) / SIZE;
  let x = sx, y = sy, d = 0; const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], AHEAD = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
  let p = [];
  do {
    p.push([x, y]); x += D[d][0]; y += D[d][1];
    const at = q => on(x + AHEAD[q % 4][0], y + AHEAD[q % 4][1]);
    if (at(d + 3)) d = (d + 3) % 4; else if (!at(d)) d = (d + 1) % 4;
  } while ((x !== sx || y !== sy) && p.length < 40000);
  for (let r = 0; r < 6; r++) p = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  const outline = p.filter((_, i) => i % 3 === 0);
  // Inside lines: the parts of strokes that are not the outline itself.
  const lines = []; const far = q => on(Math.round(q[0]), Math.round(q[1])) && outline.every(o => (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2 > 60);
  for (const s of strokes) {
    let run = []; const dense = [];
    s.forEach((a, i) => { const b = s[i + 1]; if (!b) return dense.push(a); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let j = 0; j < n; j++) dense.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); });
    for (const q of dense) if (far(q)) run.push(q); else { if (run.length > 1) lines.push(run); run = []; }
    if (run.length > 1) lines.push(run);
  }
  return { outline, lines, others: others - 1 };
}
