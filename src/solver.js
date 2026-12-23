// Tile Me More: finds the closest shape to a drawing that fills the plane.
//
// Every tile here has a boundary cut into 5 or 6 edges. Each edge is either
// its own half-turn copy, or is carried onto a partner edge by a slide, a turn
// or a flip-and-slide. If those rules hold, copies of the tile leave no gaps.
// The nine families below are the general ones from Heesch and Kienzle's list
// (IH numbers are from Grünbaum and Shephard).

const rot = a => { a *= Math.PI / 180; const c = Math.cos(a), s = Math.sin(a); return [c, -s, s, c]; };
const I = [1, 0, 0, 1], HALF = [-1, 0, 0, -1], FLIPY = [1, 0, 0, -1], FLIPX = [-1, 0, 0, 1];
// A pair is [edge, partner, matrix, reversed]. An edge paired with itself is a half-turn edge.
const slide = (a, b) => [a, b, I, true];
const half = a => [a, a, HALF, true];
const turn = (a, b, deg) => [a, b, rot(-deg), true];
const flip = (a, b, m = FLIPY) => [a, b, m, false];

export const FAMILIES = [
  { id: 'IH1', how: 'slides', n: 6, pairs: [slide(0, 3), slide(1, 4), slide(2, 5)] },
  { id: 'IH2', how: 'slides and flips', n: 6, flips: true, pairs: [slide(0, 3), flip(1, 2), flip(4, 5)] },
  { id: 'IH3', how: 'slides and flips', n: 6, flips: true, pairs: [slide(0, 3), flip(1, 5), flip(2, 4)] },
  { id: 'IH4', how: 'slides and half turns', n: 6, pairs: [slide(0, 3), half(1), half(2), half(4), half(5)] },
  { id: 'IH5', how: 'slides, half turns and flips', n: 6, flips: true, pairs: [slide(0, 3), half(1), half(2), flip(4, 5)] },
  { id: 'IH6', how: 'half turns and flips', n: 6, flips: true, pairs: [half(0), half(2), flip(1, 4), flip(3, 5, FLIPX)] },
  { id: 'IH7', how: 'third turns', n: 6, pairs: [turn(0, 1, 120), turn(2, 3, 120), turn(4, 5, 120)] },
  { id: 'IH21', how: 'third, sixth and half turns', n: 5, pairs: [half(0), turn(1, 2, 120), turn(3, 4, 60)] },
  { id: 'IH21b', how: 'third, sixth and half turns', n: 5, pairs: [half(0), turn(1, 2, 60), turn(3, 4, 120)] },
  { id: 'IH28', how: 'quarter and half turns', n: 5, pairs: [half(0), turn(1, 2, 90), turn(3, 4, 90)] },
];

// ---------- small linear algebra ----------

// Basis of { v : C v = 0 }, as rows of coefficients: v = P x.
function nullspace(C, cols) {
  const A = C.map(r => r.slice()), pivots = [];
  let r = 0;
  for (let c = 0; c < cols && r < A.length; c++) {
    let best = r;
    for (let i = r; i < A.length; i++) if (Math.abs(A[i][c]) > Math.abs(A[best][c])) best = i;
    if (Math.abs(A[best][c]) < 1e-9) continue;
    [A[r], A[best]] = [A[best], A[r]];
    const d = A[r][c];
    for (let j = 0; j < cols; j++) A[r][j] /= d;
    for (let i = 0; i < A.length; i++) if (i !== r && A[i][c]) {
      const f = A[i][c];
      for (let j = 0; j < cols; j++) A[i][j] -= f * A[r][j];
    }
    pivots.push(c); r++;
  }
  const free = [];
  for (let c = 0; c < cols; c++) if (!pivots.includes(c)) free.push(c);
  const P = Array.from({ length: cols }, () => new Float64Array(free.length));
  free.forEach((c, k) => {
    P[c][k] = 1;
    pivots.forEach((p, i) => { P[p][k] = -A[i][c]; });
  });
  return P;
}

// In-place Cholesky of a flat symmetric d x d matrix (lower triangle).
function cholesky(A, d) {
  for (let j = 0; j < d; j++) {
    const J = j * d;
    let s = A[J + j];
    for (let k = 0; k < j; k++) s -= A[J + k] * A[J + k];
    if (s <= 1e-12) return false;
    const p = A[J + j] = Math.sqrt(s);
    for (let i = j + 1; i < d; i++) {
      const R = i * d;
      let t = A[R + j];
      for (let k = 0; k < j; k++) t -= A[R + k] * A[J + k];
      A[R + j] = t / p;
    }
  }
  return true;
}
function solve(L, d, b) {
  for (let i = 0; i < d; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * d + k] * b[k];
    b[i] = s / L[i * d + i];
  }
  for (let i = d - 1; i >= 0; i--) {
    let s = b[i];
    for (let k = i + 1; k < d; k++) s -= L[k * d + i] * b[k];
    b[i] = s / L[i * d + i];
  }
}

// ---------- the corner rules of a family ----------

// For a pair, `from` corner goes to `to` corner: image(p) = to + M (p - from).
const ends = (fam, [a, b, , rev]) => ({ from: a, to: rev ? (b + 1) % fam.n : b, from2: (a + 1) % fam.n, to2: rev ? b : (b + 1) % fam.n });

function corners(fam) {
  if (fam.P) return fam.P;
  const rows = [], cols = 2 * fam.n;
  for (const pair of fam.pairs) {
    if (pair[0] === pair[1]) continue;
    const M = pair[2], e = ends(fam, pair);
    for (let q = 0; q < 2; q++) {           // to2 - to = M (from2 - from)
      const r = new Array(cols).fill(0);
      r[2 * e.to2 + q] += 1; r[2 * e.to + q] -= 1;
      for (let w = 0; w < 2; w++) { r[2 * e.from2 + w] -= M[2 * q + w]; r[2 * e.from + w] += M[2 * q + w]; }
      rows.push(r);
    }
  }
  return fam.P = nullspace(rows, cols);
}

// ---------- outlines ----------

export const area = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };

export function resample(poly, n) {
  const L = [0];
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const out = [], total = L[poly.length];
  for (let k = 0, i = 0; k < n; k++) {
    const s = total * k / n;
    while (L[i + 1] < s) i++;
    const a = poly[i], b = poly[(i + 1) % poly.length], t = (s - L[i]) / (L[i + 1] - L[i] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

// Counter-clockwise in the maths sense, centred, area 1.
export function normalise(poly) {
  let p = poly.map(q => [q[0], q[1]]);
  let A = area(p);
  if (A < 0) { p.reverse(); A = -A; }
  let cx = 0, cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]; cx += (p[j][0] + p[i][0]) * c; cy += (p[j][1] + p[i][1]) * c; }
  cx /= 6 * A; cy /= 6 * A;
  const s = 1 / Math.sqrt(A);
  return { poly: p.map(q => [(q[0] - cx) * s, (q[1] - cy) * s]), cx, cy, s };
}

const crosses = (a, b, c, d) => {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
export function isSimple(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (crosses(p[i], p[i + 1], p[j], p[(j + 1) % n])) return false;
  }
  return true;
}
export function inside(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}

// ---------- step 1: try every way to cut the outline into edges ----------

// Tries every cut of an n-point outline. The best tile for one cut is a least
// squares problem in the corners only, because running sums give the rest.
export function scan(fam, outline, n, keep) {
  const goal = resample(outline, n), P = corners(fam), d = P[0].length, K = fam.n, pairs = fam.pairs;
  const free = pairs.map(p => p[0] === p[1] ? 1 : 2);
  // Row blocks: s = to - M from, for each pair.
  const rows = pairs.map(pair => {
    const { from, to } = ends(fam, pair), M = pair[2];
    return [0, 1].map(q => Float64Array.from({ length: d }, (_, k) => P[2 * to + q][k] - M[2 * q] * P[2 * from][k] - M[2 * q + 1] * P[2 * from + 1][k]));
  });
  const gram = rows.map(([a, b]) => { const g = new Float64Array(d * d); for (let i = 0; i < d; i++) for (let j = 0; j <= i; j++) g[i * d + j] = a[i] * a[j] + b[i] * b[j]; return g; });
  const base = new Float64Array(d * d);
  for (const r of P) for (let i = 0; i < d; i++) for (let j = 0; j <= i; j++) base[i * d + j] += r[i] * r[j];

  let heap = [], worst = Infinity;
  const push = (cost, start, len, phi) => {
    heap.push({ cost, start, len: len.slice(), phi });
    if (heap.length >= keep * 24) { heap.sort((a, b) => a.cost - b.cost); heap.length = keep * 8; worst = heap[heap.length - 1].cost; }
  };
  const A = new Float64Array(d * d), b = new Float64Array(d), y = new Float64Array(d);
  const angles = fam.flips ? 12 : 1;
  for (let ph = 0; ph < angles; ph++) {
    const phi = Math.PI * ph / angles, c = Math.cos(phi), s = Math.sin(phi);
    const X = new Float64Array(n), Y = new Float64Array(n);
    goal.forEach((p, i) => { X[i] = c * p[0] + s * p[1]; Y[i] = -s * p[0] + c * p[1]; });
    const w = 2 * n + 1, sx = new Float64Array(w), sy = new Float64Array(w), sq = new Float64Array(w);
    for (let i = 0; i < 2 * n; i++) { const k = i % n; sx[i + 1] = sx[i] + X[k]; sy[i + 1] = sy[i] + Y[k]; sq[i + 1] = sq[i] + X[k] * X[k] + Y[k] * Y[k]; }
    const total = sq[n];
    // Running sums of products along diagonals: i with sum - i (reversed) or i + shift (same way).
    const dot = new Float64Array(n * w), cross = new Float64Array(n * w), mir = new Float64Array(n * w);
    for (let k = 0; k < n; k++) for (let i = 0; i < 2 * n; i++) {
      const a = i % n, r = ((k - i) % n + n) % n, f = (i + k) % n, at = k * w + i;
      dot[at + 1] = dot[at] + X[r] * X[a] + Y[r] * Y[a];
      cross[at + 1] = cross[at] + Y[r] * X[a] - X[r] * Y[a];
      mir[at + 1] = mir[at] + X[f] * X[a] - Y[f] * Y[a];
    }
    const len = new Array(K), at = new Array(K + 1);
    const test = start => {
      at[0] = start;
      for (let k = 0; k < K; k++) at[k + 1] = at[k] + len[k];
      A.set(base); b.fill(0);
      for (let k = 0; k < K; k++) { const i = at[k] % n, x = X[i], z = Y[i], p = P[2 * k], q = P[2 * k + 1]; for (let j = 0; j < d; j++) b[j] += p[j] * x + q[j] * z; }
      let cost = total;
      for (let r = 0; r < pairs.length; r++) {
        const [e, f, M, rev] = pairs[r], m = len[e] - 1;
        if (m < 1) continue;
        const i0 = at[e] % n + 1, j0 = at[f] % n + 1, wt = e === f ? 0.25 : 0.5;
        const ax = sx[i0 + m] - sx[i0], ay = sy[i0 + m] - sy[i0], bx = sx[j0 + m] - sx[j0], by = sy[j0 + m] - sy[j0];
        const dx = bx - M[0] * ax - M[1] * ay, dy = by - M[2] * ax - M[3] * ay;
        let c;
        if (rev) { const row = ((at[e] + at[f] + len[f]) % n) * w; c = M[0] * (dot[row + i0 + m] - dot[row + i0]) + M[2] * (cross[row + i0 + m] - cross[row + i0]); }
        else { const row = ((at[f] - at[e]) % n + n) % n * w; c = M[0] * (mir[row + i0 + m] - mir[row + i0]); }
        // sum |D - s|^2 over the edge; the points themselves only count through this
        const own = sq[i0 + m] - sq[i0] + sq[j0 + m] - sq[j0];
        cost += wt * (own - 2 * c) - (e === f ? own / 2 : own);
        const g = gram[r], R = rows[r], k = wt * m;
        for (let i = 0; i < d; i++) { const I = i * d; for (let j = 0; j <= i; j++) A[I + j] += k * g[I + j]; b[i] += wt * (R[0][i] * dx + R[1][i] * dy); }
      }
      if (!cholesky(A, d)) return;
      for (let i = 0; i < d; i++) { let t = b[i]; for (let k = 0; k < i; k++) t -= A[i * d + k] * y[k]; y[i] = t / A[i * d + i]; cost -= y[i] * y[i]; }
      if (cost < worst) push(cost, start, len, phi);
    };
    const place = (r, left) => {
      const last = r === pairs.length - 1, f = free[r];
      if (last && left % f) return;
      const need = pairs.slice(r + 1).reduce((t, _, i) => t + free[r + 1 + i], 0);
      for (let l = last ? left / f : 1; l * f <= left - need; l++) {
        len[pairs[r][0]] = len[pairs[r][1]] = l;
        if (last) { for (let s0 = 0; s0 < n; s0++) test(s0); return; }
        place(r + 1, left - l * f);
      }
    };
    place(0, n);
  }
  // Best first, skipping cuts that are nearly the same as one already taken.
  heap.sort((a, b) => a.cost - b.cost);
  const out = [];
  for (const h of heap) {
    let k = h.start; h.cuts = h.len.map(l => { const r = k % n; k += l; return r / n; });
    const near = o => h.cuts.every((c, i) => { const e = Math.abs(c - o.cuts[i]); return Math.min(e, 1 - e) < 1.5 / n; });
    // The same cut can also turn up under another numbering, with the same cost.
    h.set = h.cuts.slice().sort((a, b) => a - b).join();
    const twin = o => o.set === h.set && Math.abs(o.cost - h.cost) < 1e-7;
    if (!out.some(o => near(o) || twin(o))) { out.push(h); if (out.length === keep) break; }
  }
  return out.map(h => ({ cost: h.cost / n, cuts: h.cuts, phi: h.phi }));
}

// ---------- step 2: bend the drawing onto a cut, keeping its parts in shape ----------

// Links hold the drawing together: along the outline and straight across its
// inside, so a thin leg stays a leg. stiff(x, y) can make some parts firmer.
export function prepare(outline, M = 120, stiff = null) {
  const g = resample(outline, M), links = [];
  const clear = (i, j) => {
    const a = g[i], b = g[j];
    for (const t of [0.1, 0.5, 0.9]) if (!inside(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
    for (let k = 0; k < M; k++) { const l = (k + 1) % M; if (k === i || k === j || l === i || l === j) continue; if (crosses(a, b, g[k], g[l])) return false; }
    return true;
  };
  for (let i = 0; i < M; i++) {
    const c = [];
    for (let j = 0; j < M; j++) { const gap = Math.min((i - j + M) % M, (j - i + M) % M); if (gap > 3) c.push([Math.hypot(g[i][0] - g[j][0], g[i][1] - g[j][1]), j]); }
    c.sort((a, b) => a[0] - b[0]);
    let got = 0;
    for (const [d, j] of c) {
      if (got >= 4) break;
      if (!clear(i, j)) continue;
      got++;
      const k = stiff ? stiff((g[i][0] + g[j][0]) / 2, (g[i][1] + g[j][1]) / 2) : 1;
      links.push([i, j, 0.012 * k / Math.max(d, 0.04)]);
    }
  }
  return { ring: g, M, links };
}

const ringPoint = (g, s) => { const M = g.length; s = ((s % M) + M) % M; const i = Math.floor(s), t = s - i, a = g[i], b = g[(i + 1) % M]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };

// Sets up the bend for one cut. Every outline point is written in terms of the
// free numbers x (corners, then one side of each pair), so the rules always hold.
export function setup(fam, prep, cuts) {
  const { ring, M, links } = prep, K = fam.n, P = corners(fam), nc = P[0].length;
  const arc = cuts.map((c, k) => ((cuts[(k + 1) % K] - c) % M + M) % M);
  const m = new Array(K);
  for (const [a, b] of fam.pairs) m[a] = m[b] = Math.max(1, Math.round((arc[a] + arc[b]) / 2));
  const first = []; let N = 0;
  for (let k = 0; k < K; k++) { first.push(N); N += m[k]; }
  const rest = [], ringPos = [];
  for (let k = 0; k < K; k++) for (let i = 0; i < m[k]; i++) { const s = cuts[k] + arc[k] * i / m[k]; ringPos.push(s); rest.push(ringPoint(ring, s)); }
  // expr[2i + q] = list of [variable, coefficient]
  const expr = new Array(2 * N); let nv = nc;
  const corner = (k, q) => { const o = []; P[2 * (k % K) + q].forEach((c, j) => { if (Math.abs(c) > 1e-12) o.push([j, c]); }); return o; };
  for (let k = 0; k < K; k++) for (let q = 0; q < 2; q++) expr[2 * first[k] + q] = corner(k, q);
  const merge = l => { const t = new Map(); for (const [j, c] of l) t.set(j, (t.get(j) || 0) + c); return [...t].filter(e => Math.abs(e[1]) > 1e-12); };
  const scale = (l, c) => l.map(([j, v]) => [j, v * c]);
  for (const pair of fam.pairs) {
    const [a, b, R, rev] = pair, { from, to } = ends(fam, pair), n = m[a];
    for (let i = 1; i < n; i++) {
      const p = first[a] + i, t = first[b] + (rev ? n - i : i);
      if (a === b) {
        if (i > n - i) break;
        if (i === n - i) { for (let q = 0; q < 2; q++) expr[2 * p + q] = merge([...scale(corner(from, q), 0.5), ...scale(corner(to, q), 0.5)]); break; }
      }
      for (let q = 0; q < 2; q++) expr[2 * p + q] = [[nv++, 1]];
      for (let q = 0; q < 2; q++) {
        const l = [...corner(to, q)];
        for (let w = 0; w < 2; w++) if (R[2 * q + w]) l.push(...scale(expr[2 * p + w], R[2 * q + w]), ...scale(corner(from, w), -R[2 * q + w]));
        expr[2 * t + q] = merge(l);
      }
    }
  }
  // Links between the resampled points.
  const near = new Array(M).fill(0), gap = new Array(M).fill(1e9);
  ringPos.forEach((s, i) => { for (const r of [Math.floor(s), Math.floor(s) + 1]) { const k = (r % M + M) % M, e = Math.abs(r - s); if (e < gap[k]) { gap[k] = e; near[k] = i; } } });
  const L = [];
  for (let i = 0; i < N; i++) { L.push([i, (i + 1) % N, 1], [i, (i + 2) % N, 0.5]); }
  for (const [i, j, w] of links) { const a = near[i], b = near[j]; if (a !== b) L.push([a, b, w]); }
  const flat = new Float64Array(L.length * 5);
  L.forEach(([a, b, w], i) => flat.set([a, b, w, rest[b][0] - rest[a][0], rest[b][1] - rest[a][1]], i * 5));
  // Normal matrix: links plus a light pin so the tile does not drift.
  const A = new Float64Array(nv * nv), PIN = 1e-4;
  const add = (l, w, A) => { for (const [i, c] of l) for (const [j, e] of l) if (j <= i) A[i * nv + j] += w * c * e; };
  const diff = [];
  for (const [a, b, w] of L) for (let q = 0; q < 2; q++) { const l = merge([...expr[2 * b + q], ...scale(expr[2 * a + q], -1)]); diff.push(l); add(l, w, A); }
  for (const e of expr) add(e, PIN, A);
  const plain = A.slice();
  if (!cholesky(A, nv)) return null;
  return { plain, add, pins: [], fam, prep, cuts: cuts.slice(), N, nv, m, first, rest, ringPos, expr, L: flat, diff, A, PIN };
}

// Pins hold outline point i at a place. The partner edge follows by itself.
const HOLD = 3;
export function pin(S, pins) {
  const A = S.plain.slice();
  for (const { i } of pins) for (let q = 0; q < 2; q++) S.add(S.expr[2 * i + q], HOLD, A);
  if (cholesky(A, S.nv)) { S.A = A; S.pins = pins; }
}

// Alternates between turning each part to match and solving for the outline.
export function bend(S, phi = 0, rounds = 12, start = null) {
  const { N, nv, rest, expr, L, diff, PIN } = S, nl = L.length / 5;
  const cs = new Float64Array(N), sn = new Float64Array(N), u = new Float64Array(2 * N), b = new Float64Array(nv);
  cs.fill(Math.cos(phi)); sn.fill(-Math.sin(phi));
  const c0 = cs[0], s0 = sn[0];
  if (start) { u.set(start); turnParts(); }
  function turnParts() {
    const p = new Float64Array(N), q = new Float64Array(N);
    for (let k = 0; k < nl; k++) {
      const o = k * 5, i = L[o], j = L[o + 1], w = L[o + 2], x = L[o + 3], y = L[o + 4];
      const X = u[2 * j] - u[2 * i], Y = u[2 * j + 1] - u[2 * i + 1], c = w * (x * X + y * Y), s = w * (x * Y - y * X);
      p[i] += c; q[i] += s; p[j] += c; q[j] += s;
    }
    for (let i = 0; i < N; i++) { const h = Math.hypot(p[i], q[i]) || 1; cs[i] = p[i] / h; sn[i] = q[i] / h; }
  }
  for (let r = 0; r < rounds; r++) {
    b.fill(0);
    for (let k = 0; k < nl; k++) {
      const o = k * 5, i = L[o], j = L[o + 1], w = L[o + 2], x = L[o + 3], y = L[o + 4];
      const c = (cs[i] + cs[j]) / 2, s = (sn[i] + sn[j]) / 2, X = w * (c * x - s * y), Y = w * (s * x + c * y);
      for (const e of diff[2 * k]) b[e[0]] += e[1] * X;
      for (const e of diff[2 * k + 1]) b[e[0]] += e[1] * Y;
    }
    for (let i = 0; i < N; i++) {
      const x = c0 * rest[i][0] - s0 * rest[i][1], y = s0 * rest[i][0] + c0 * rest[i][1];
      for (const e of expr[2 * i]) b[e[0]] += PIN * e[1] * x;
      for (const e of expr[2 * i + 1]) b[e[0]] += PIN * e[1] * y;
    }
    for (const { i, at } of S.pins) for (let q = 0; q < 2; q++) for (const e of expr[2 * i + q]) b[e[0]] += HOLD * e[1] * at[q];
    solve(S.A, nv, b);
    for (let i = 0; i < 2 * N; i++) { let t = 0; for (const e of expr[i]) t += e[1] * b[e[0]]; u[i] = t; }
    turnParts();
  }
  let cost = 0;
  for (let k = 0; k < nl; k++) {
    const o = k * 5, i = L[o], j = L[o + 1], w = L[o + 2], x = L[o + 3], y = L[o + 4];
    const X = u[2 * j] - u[2 * i], Y = u[2 * j + 1] - u[2 * i + 1];
    for (const t of [i, j]) cost += w / 2 * ((X - cs[t] * x + sn[t] * y) ** 2 + (Y - sn[t] * x - cs[t] * y) ** 2);
  }
  const tile = []; for (let i = 0; i < N; i++) tile.push([u[2 * i], u[2 * i + 1]]);
  return { cost, tile, u, x: b };
}

export function fit(fam, prep, cuts, phi, rounds) {
  const S = setup(fam, prep, cuts);
  if (!S) return null;
  const r = bend(S, phi, rounds);
  return { fam: fam.id, cuts: S.cuts, phi, cost: r.cost, tile: r.tile, u: r.u, S };
}

// Slides the cuts along the outline while that helps.
export function polish(fam, prep, best, steps = [5, 2, 1]) {
  const M = prep.M, K = fam.n;
  for (const step of steps) for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let k = 0; k <= K; k++) for (const dir of [step, -step]) {
      const cuts = best.cuts.map((c, i) => k === K || i === k ? (c + dir + M) % M : c);
      let ok = true, sum = 0;
      for (let i = 0; i < K; i++) { const l = ((cuts[(i + 1) % K] - cuts[i]) % M + M) % M; if (l < 1) ok = false; sum += l; }
      if (!ok || Math.abs(sum - M) > 1e-6) continue;
      const t = fit(fam, prep, cuts, best.phi, 8);
      if (t && t.cost < best.cost * 0.999) { best = t; moved = true; break; }
    }
    if (!moved) break;
  }
  return best;
}

// Everything for one family: returns tiles, best first. The search runs on a
// rough outline (rough) and only the winners are bent at full detail (fine).
export function search(fam, outline, rough, fine, want = 2) {
  const cand = scan(fam, outline, fam.id === 'IH4' ? 30 : 36, 30);
  const fits = cand.map(c => fit(fam, rough, c.cuts.map(x => Math.round(x * rough.M)), c.phi, 8)).filter(Boolean);
  fits.sort((a, b) => a.cost - b.cost);
  const out = [], M = rough.M;
  const same = (a, b) => a.cuts.every((c, i) => { const e = Math.abs(c - b.cuts[i]); return Math.min(e, M - e) <= 3; });
  for (const f of fits.slice(0, want * 4)) {
    if (out.length === want) break;
    const p = polish(fam, rough, f);
    if (out.some(o => same(o.p, p) || Math.abs(o.p.cost - p.cost) < 0.004 * p.cost)) continue;
    const r = fit(fam, fine, p.cuts.map(c => c * fine.M / M), p.phi, 40);
    if (r && area(r.tile) > 0.3 && isSimple(r.tile)) out.push({ p, r });
  }
  return out.map(o => o.r).sort((a, b) => a.cost - b.cost);
}

// ---------- laying the copies ----------

// Isometries are [a, b, c, d, x, y]: p -> (a px + b py + x, c px + d py + y).
export const apply = (g, p) => [g[0] * p[0] + g[1] * p[1] + g[4], g[2] * p[0] + g[3] * p[1] + g[5]];
export const mul = (g, h) => [g[0] * h[0] + g[1] * h[2], g[0] * h[1] + g[1] * h[3], g[2] * h[0] + g[3] * h[2], g[2] * h[1] + g[3] * h[3], g[0] * h[4] + g[1] * h[5] + g[4], g[2] * h[4] + g[3] * h[5] + g[5]];
const inverse = g => { const [a, b, c, d, x, y] = g; return [a, c, b, d, -(a * x + c * y), -(b * x + d * y)]; };

// The copy across each edge.
export function neighbours(fam, corner) {
  const out = new Array(fam.n);
  for (const pair of fam.pairs) {
    const [a, b, M] = pair, { from, to } = ends(fam, pair), f = corner[from], t = corner[to];
    const g = [...M, t[0] - M[0] * f[0] - M[1] * f[1], t[1] - M[2] * f[0] - M[3] * f[1]];
    out[b] = g;
    out[a] = inverse(g);
  }
  return out;
}

export function spread(gens, visible, limit = 4000) {
  const seen = [], grid = new Map(), cell = 0.5;
  const find = g => {
    const cx = Math.floor(g[4] / cell), cy = Math.floor(g[5] / cell);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of grid.get((cx + i) + ',' + (cy + j)) || []) {
      const h = seen[k].g; let e = 0; for (let q = 0; q < 6; q++) e = Math.max(e, Math.abs(h[q] - g[q]));
      if (e < 0.02) return k;
    }
    return -1;
  };
  const put = (g, ring, from, edge) => { const k = Math.floor(g[4] / cell) + ',' + Math.floor(g[5] / cell); (grid.get(k) || grid.set(k, []).get(k)).push(seen.length); seen.push({ g, ring, from, edge }); };
  put([1, 0, 0, 1, 0, 0], 0, -1, -1);
  for (let i = 0; i < seen.length && seen.length < limit; i++) gens.forEach((h, e) => {
    const g = mul(seen[i].g, h);
    if (visible(g) && find(g) < 0) put(g, seen[i].ring + 1, i, e);
  });
  seen.find = find;
  return seen;
}

// Colours the copies so that neighbours differ and the pattern keeps its symmetry.
export function colouring(fam, gens, lengths) {
  const patch = spread(gens, g => Math.hypot(g[4], g[5]) < 5.2, 400), idx = patch.map(t => gens.map(h => patch.find(mul(t.g, h))));
  for (const c of [2, 3, 4]) {
    const perms = [[]]; for (let i = 0; i < c; i++) { const next = []; for (const p of perms) for (let v = 0; v < c; v++) if (!p.includes(v)) next.push([...p, v]); perms.splice(0, perms.length, ...next); }
    const inv = p => { const q = []; p.forEach((v, i) => { q[v] = i; }); return q; };
    const act = new Array(fam.n);
    const check = () => {
      const got = new Array(patch.length); got[0] = perms.find(p => p.every((v, i) => v === i));
      for (let i = 0; i < patch.length; i++) for (let e = 0; e < fam.n; e++) {
        const j = idx[i][e]; if (j < 0) continue;
        const v = act[e].map(k => got[i][k]);
        if (!got[j]) got[j] = v; else if (got[j].some((k, q) => k !== v[q])) return false;
        if (lengths[e] > 0.03 && got[j][0] === got[i][0]) return false;
      }
      return true;
    };
    const go = r => {
      if (r === fam.pairs.length) return check();
      const [a, b] = fam.pairs[r];
      for (const p of perms) { if (a === b && p.some((v, i) => p[v] !== i)) continue; act[b] = p; act[a] = inv(p); if (go(r + 1)) return true; }
      return false;
    };
    if (go(0)) return { count: c, act: act.map(p => p.slice()) };
  }
  return null;
}

// ---------- moving the inside of the drawing along with its outline ----------

// Mean value coordinates (Floater): a point inside `from` moves with the outline.
export function carry(from, to, p) {
  const n = from.length, w = new Float64Array(n), dx = [], dy = [], r = []; let sum = 0;
  for (let i = 0; i < n; i++) { dx[i] = from[i][0] - p[0]; dy[i] = from[i][1] - p[1]; r[i] = Math.hypot(dx[i], dy[i]); if (r[i] < 1e-6) return to[i].slice(); }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, c = dx[i] * dy[j] - dy[i] * dx[j], d = dx[i] * dx[j] + dy[i] * dy[j];
    const t = c / (r[i] * r[j] + d || 1e-12);
    w[i] += t / r[i]; w[j] += t / r[j]; sum += t / r[i] + t / r[j];
  }
  let x = 0, y = 0; for (let i = 0; i < n; i++) { x += w[i] * to[i][0]; y += w[i] * to[i][1]; }
  return [x / sum, y / sum];
}

// Best turn and slide (no scaling) that lays `a` over `b`.
export function align(a, b) {
  const n = a.length, m = p => p.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]), A = m(a), B = m(b);
  let c = 0, s = 0;
  for (let i = 0; i < n; i++) { const x = a[i][0] - A[0], y = a[i][1] - A[1], X = b[i][0] - B[0], Y = b[i][1] - B[1]; c += x * X + y * Y; s += x * Y - y * X; }
  const h = Math.hypot(c, s) || 1; c /= h; s /= h;
  return [c, -s, s, c, B[0] - c * A[0] + s * A[1], B[1] - s * A[0] - c * A[1]];
}

// Share of the drawing and the tile that lie on top of each other.
export function overlap(rest, tile) {
  const g = align(tile, rest), t = tile.map(p => apply(g, p)); let both = 0, any = 0;
  for (let y = -2.5; y < 2.5; y += 0.03) for (let x = -2.5; x < 2.5; x += 0.03) { const a = inside(rest, x, y), b = inside(t, x, y); if (a || b) any++; if (a && b) both++; }
  return both / any;
}

// Lower is better: how much it had to bend, and how much of the drawing it still covers.
export const score = r => r.cost / overlap(r.S.rest, r.tile) ** 2;

// Parts near inside lines (a face, say) bend less.
export const firmer = pts => (x, y) => { let m = 9; for (const q of pts) m = Math.min(m, (q[0] - x) ** 2 + (q[1] - y) ** 2); return 1 + 2 * Math.exp(-m / 0.02); };
