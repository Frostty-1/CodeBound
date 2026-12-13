import { rng, T } from './util.js';
import { W, H, G, WA, IRON, COPPER, DX, DY } from './world.js';

// The terrain never changes, so it is painted once into 4 full-world canvases (one per water frame)
// and the game just blits one of them each frame.
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return c; };
const R = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const seed = (x, y, k) => (Math.imul(x + 101, 73856093) ^ Math.imul(y + 211, 19349663) ^ Math.imul(k + 7, 83492791)) >>> 0;
const pri = t => t === WA ? 0 : t === G ? 2 : 1;          // higher priority overlaps lower at tile edges
const GRASS = [['#3f6e2f', '#355f28', '#4a7d37'], ['#4a7d37', '#3f6e2f', '#58903f'], ['#548a3f', '#4a7d37', '#639a49']];
const tone = (x, y) => { const v = Math.sin(x * .37 + 1) + Math.sin(y * .31 + x * .11) + Math.sin((x + y) * .19 + 2); return v < -.7 ? 0 : v > .8 ? 2 : 1; };
const mod = (a, n) => ((a % n) + n) % n;

function baseTile(g, world, x, y, f) {
  const t = world.t[y][x], r = rng(seed(x, y, 1)), X = x * T, Y = y * T;
  if (t === G) {
    const tn = tone(x, y), p = GRASS[tn];
    R(g, p[0], X, Y, T, T);
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy], s) => {       // ragged blend into a neighbour with a different tone
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || world.t[ny][nx] !== G || tone(nx, ny) === tn) return;
      const q = GRASS[tone(nx, ny)][0]; let d = 1;
      for (let i = 0; i < T; i++) {
        d = Math.max(0, Math.min(3, d + (r() * 3 | 0) - 1));
        if (s === 0) R(g, q, X + T - d, Y + i, d, 1); else if (s === 1) R(g, q, X + i, Y + T - d, 1, d);
        else if (s === 2) R(g, q, X, Y + i, d, 1); else R(g, q, X + i, Y, 1, d);
      }
    });
    for (let i = 0; i < 34; i++) R(g, r() < .55 ? p[1] : p[2], X + (r() * T | 0), Y + (r() * T | 0));
    for (let i = 0; i < 2; i++) { const a = X + 1 + (r() * 13 | 0), b = Y + 2 + (r() * 11 | 0); R(g, '#2f5624', a, b, 1, 2); R(g, p[2], a + 1, b + 1); }
  } else if (t === WA) {
    R(g, '#2c6296', X, Y, T, T);
    for (let ly = 0; ly < T; ly++) {
      const wy = Y + ly, m = wy % 6, k = wy / 6 | 0;
      if (m !== 1 && m !== 4) continue;
      for (let lx = 0; lx < T; lx++) {
        const wx = X + lx;
        if (m === 1 && mod(wx + f * 4 + k * 7, 16) < 4) R(g, '#4f8fc7', wx, wy);
        if (m === 4 && mod(wx - f * 4 + k * 5, 16) < 3) R(g, '#3a76ae', wx, wy);
      }
    }
  } else {
    R(g, '#7c5f3f', X, Y, T, T);
    for (let i = 0; i < 40; i++) R(g, r() < .5 ? '#6b5134' : '#8d6f4b', X + (r() * T | 0), Y + (r() * T | 0));
    if (r() < .4) { const a = X + (r() * 13 | 0), b = Y + (r() * 13 | 0); R(g, '#a39580', a, b, 2); R(g, '#5a4733', a, b + 1, 2); }
    if (t === IRON) R(g, 'rgba(45,60,85,.28)', X, Y, T, T);
    if (t === COPPER) R(g, 'rgba(120,55,20,.25)', X, Y, T, T);
  }
}
// ragged strip of the higher-priority neighbour grown into this tile
function band(og, base, x, y, s, water, r) {
  const nx = x + DX[s], ny = y + DY[s], X = x * T, Y = y * T;
  let d = 1 + (r() * 3 | 0);
  for (let i = 0; i < T; i++) {
    d = Math.max(1, Math.min(3, d + (r() * 3 | 0) - 1));
    if (s === 3) og.drawImage(base, nx * T + i, ny * T + T - d, 1, d, X + i, Y, 1, d);
    else if (s === 1) og.drawImage(base, nx * T + i, ny * T, 1, d, X + i, Y + T - d, 1, d);
    else if (s === 0) og.drawImage(base, nx * T, ny * T + i, d, 1, X + T - d, Y + i, d, 1);
    else og.drawImage(base, nx * T + T - d, ny * T + i, d, 1, X, Y + i, d, 1);
    if (!water) continue;
    const [rx, ry] = s === 3 ? [X + i, Y + d] : s === 1 ? [X + i, Y + T - 1 - d] : s === 0 ? [X + T - 1 - d, Y + i] : [X + d, Y + i];
    if (s === 3) { R(og, '#5b4128', rx, ry); R(og, '#47331f', rx, ry + 1); }          // earth bank on the far shore
    else { R(og, '#a9d4ee', rx, ry); if (!(i & 1)) R(og, '#78b2dd', rx + (s === 0 ? -1 : s === 2 ? 1 : 0), ry + (s === 1 ? -1 : 0)); }
  }
}
function corner(og, base, x, y, sx, sy) {
  const X = x * T, Y = y * T, cx = sx > 0 ? T - 1 : 0, cy = sy > 0 ? T - 1 : 0;
  const nx0 = (x + sx) * T + (sx > 0 ? 0 : T - 1), ny0 = (y + sy) * T + (sy > 0 ? 0 : T - 1);
  for (let j = 0; j < 3; j++) for (let c = 0; c < 3 - j; c++) og.drawImage(base, nx0 + sx * c, ny0 + sy * j, 1, 1, X + cx - sx * c, Y + cy - sy * j, 1, 1);
}
function transitions(og, base, world, x, y) {
  const pa = pri(world.t[y][x]);
  const hi = (i, j) => i >= 0 && j >= 0 && i < W && j < H && pri(world.t[j][i]) > pa;
  for (let s = 0; s < 4; s++) if (hi(x + DX[s], y + DY[s])) band(og, base, x, y, s, pa === 0, rng(seed(x, y, 10 + s)));
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]])
    if (hi(x + sx, y + sy) && !hi(x + sx, y) && !hi(x, y + sy)) corner(og, base, x, y, sx, sy);
}

const BIG = { [IRON]: ['.ooo.', 'ohhbo', 'obbso', '.ooo.'], [COPPER]: ['.oo.', 'ohbo', 'obso', '.oo.'] };
const SMALL = { [IRON]: ['.o.', 'oho', '.o.'], [COPPER]: ['.o.', 'oho', '.o.'] };
const ROCK = { [IRON]: { o: '#1a1c22', h: '#d6dde6', b: '#9aa6b4', s: '#5d6876' }, [COPPER]: { o: '#1a1c22', h: '#f2b27a', b: '#d9783a', s: '#8f4a22' } };
function ores(og, world) {
  const tt = (px, py) => { const i = Math.floor(px / T), j = Math.floor(py / T); return i < 0 || j < 0 || i >= W || j >= H ? -1 : world.t[j][i]; };
  const rich = (x, y, t) => { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!(i || j) ? 0 : world.t[y + j]?.[x + i] === t) n++; return n; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {          // loose flecks first
    const t = world.t[y][x]; if (t < IRON) continue;
    const r = rng(seed(x, y, 29));
    for (let i = 0; i < 3; i++) R(og, t === IRON ? '#c0cad6' : '#e29a5a', x * T + (r() * T | 0), y * T + (r() * T | 0));
  }
  const placed = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {          // then rocks, denser toward the middle of a patch
    const t = world.t[y][x]; if (t < IRON) continue;
    const r = rng(seed(x, y, 30)), rc = rich(x, y, t); let n = 0;
    for (let k = 0; k < 4 + rc && n < 2 + (rc > 5 ? 1 : 0); k++) {
      const pat = r() < .35 ? SMALL[t] : BIG[t], w = pat[0].length, h = pat.length;
      const bx = x * T + (r() * T | 0) - 2, by = y * T + (r() * T | 0) - 2;
      if ([[bx - 3, by - 3], [bx + w + 2, by - 3], [bx - 3, by + h + 2], [bx + w + 2, by + h + 2]].some(([a, b]) => tt(a, b) !== t)) continue;
      if (placed.some(p => bx < p.x + p.w + 1 && bx + w + 1 > p.x && by < p.y + p.h + 1 && by + h + 1 > p.y)) continue;
      placed.push({ x: bx, y: by, w, h }); n++;
      const pal = ROCK[t], patina = t === COPPER && r() < .5;
      pat.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) R(og, patina && ch === 'b' ? '#3fa890' : pal[ch], bx + i, by + j); }));
    }
  }
}
function decor(og, world) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (world.t[y][x] !== G || Math.hypot(x - 24, y - 16) < 4) continue;
    let clear = true;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (world.t[y + j]?.[x + i] !== G) clear = false;
    if (!clear) continue;
    const r = rng(seed(x, y, 50)), u = r(), X = x * T, Y = y * T;
    if (u < .03) {
      const cols = ['#e8e0c8', '#e3c34a', '#a08ad0'];
      for (let i = 0; i < 2 + (r() * 2 | 0); i++) { const fx = X + 2 + (r() * 12 | 0), fy = Y + 3 + (r() * 10 | 0); R(og, '#2f5624', fx, fy + 1); R(og, cols[r() * 3 | 0], fx, fy); }
    } else if (u < .05) {
      const sx = X + 3 + (r() * 8 | 0), sy = Y + 4 + (r() * 8 | 0);
      R(og, '#4b4d49', sx, sy + 2, 3); R(og, '#7f827c', sx, sy, 3, 2); R(og, '#a3a59f', sx, sy, 2);
    }
  }
}
function paint(world, f) {
  const base = cnv(W * T, H * T), bg = base.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) baseTile(bg, world, x, y, f);
  const out = cnv(W * T, H * T), og = out.getContext('2d');
  og.drawImage(base, 0, 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) transitions(og, base, world, x, y);
  ores(og, world); decor(og, world);
  return out;
}
export const buildTerrain = world => [0, 1, 2, 3].map(f => paint(world, f));
