export const T = 16;

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const P = { ol: '#241c16', g1: '#4a8a2f', g2: '#5a9e3a', g3: '#6cb347', g4: '#3d7a28',
            d1: '#7a5c3a', d2: '#8a6a45', d3: '#9c7b52' };
const mk = (s = T) => { const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const R = (g, col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
const rot = (src, d) => { const [c, g] = mk(); g.translate(8, 8); g.rotate(d * Math.PI / 2);
  g.translate(-8, -8); g.drawImage(src, 0, 0); return c; };

// ---------- terrain ----------
function grass(seed) {
  const [c, g] = mk(), r = rng(seed);
  R(g, P.g2, 0, 0, 16, 16);
  for (let i = 0; i < 40; i++) R(g, r() < .5 ? P.g1 : P.g3, r() * 16 | 0, r() * 16 | 0);
  for (let i = 0; i < 2; i++) { const x = 1 + r() * 13 | 0, y = 2 + r() * 12 | 0;
    R(g, P.g4, x, y, 1, 2); R(g, P.g4, x + 1, y + 1); }
  return c;
}
function dirt(seed) {
  const [c, g] = mk(), r = rng(seed);
  R(g, P.d2, 0, 0, 16, 16);
  for (let i = 0; i < 36; i++) R(g, r() < .5 ? P.d1 : P.d3, r() * 16 | 0, r() * 16 | 0);
  for (let i = 0; i < 3; i++) { const x = r() * 13 | 0, y = r() * 13 | 0;
    R(g, '#a89880', x, y, 2, 1); R(g, '#6a5a48', x, y + 1, 2, 1); }
  return c;
}
function ore(seed, col) {
  const [c, g] = mk(), r = rng(seed);
  g.drawImage(dirt(seed + 9), 0, 0);
  for (let i = 0; i < 6; i++) { const x = 1 + r() * 11 | 0, y = 1 + r() * 11 | 0;
    R(g, col[2], x, y + 1, 3, 2); R(g, col[0], x, y, 3, 2); R(g, col[1], x + 1, y); }
  return c;
}
function water(f) {
  const [c, g] = mk();
  R(g, '#2d6aa8', 0, 0, 16, 16);
  for (const y of [3, 10]) for (let k = 0; k < 2; k++)
    R(g, '#5fa3dc', (f * 2 + k * 8 + (y === 10 ? 4 : 0)) % 16, y, 4, 1);
  return c;
}

// ---------- belts & machines ----------
function conv(f) {                       // drawn facing east, rotated later
  const [c, g] = mk();
  R(g, '#1f2126', 0, 0, 16, 16);
  R(g, '#555a63', 0, 1, 16, 1); R(g, '#555a63', 0, 14, 16, 1);
  R(g, '#3b3e45', 0, 2, 16, 12);
  for (let k = 0; k < 2; k++) for (let dy = 0; dy < 8; dy++) {
    const x = f * 4 + k * 8 + Math.min(dy, 7 - dy);
    R(g, '#6a707a', x % 16, 4 + dy); R(g, '#4a4f58', (x + 1) % 16, 4 + dy);
  }
  return c;
}
const NUB = (() => { const [c, g] = mk(); R(g, '#2a2c31', 13, 6, 3, 4); R(g, '#f2c230', 15, 7, 1, 2); return c; })();
const nub = (src, d) => { const [c, g] = mk(); g.drawImage(src, 0, 0); g.drawImage(rot(NUB, d), 0, 0); return c; };

function minerBase(f) {                  // f: 0/1 active, 2 idle
  const [c, g] = mk(), e = f === 1 ? 1 : 0;
  R(g, P.ol, 3, 0, 2, 3); R(g, P.ol, 11, 0, 2, 3); R(g, '#f0a64a', 3, 0);
  R(g, P.ol, 1, 2, 14, 13); R(g, '#d9822b', 2, 3, 12, 11);
  R(g, '#f0a64a', 2, 3, 12, 1); R(g, '#a85f1c', 2, 13, 12, 1);
  for (let i = 0; i < 12; i += 4) { R(g, '#f2c230', 2 + i, 11, 2, 2); R(g, P.ol, 4 + i, 11, 2, 2); }
  R(g, P.ol, 5, 5, 6, 5); R(g, '#b8c0cc', 7, 5, 2, 3 + e); R(g, '#7d8794', 7, 8 + e, 2, 1);
  R(g, f < 2 ? (f ? '#ff5030' : '#ffa080') : '#7a2a1c', 12, 4);
  R(g, 'rgba(0,0,0,.3)', 2, 15, 13, 1);
  return c;
}
function furnaceBase(f) {                // 0/1 burning, 2 cold
  const [c, g] = mk(), on = f < 2;
  R(g, P.ol, 1, 3, 14, 12); R(g, '#7d776b', 2, 4, 12, 10);
  R(g, '#9a9486', 2, 4, 12, 1);
  R(g, '#625d53', 2, 7, 12); R(g, '#625d53', 2, 10, 12); R(g, '#625d53', 6, 4, 1, 3); R(g, '#625d53', 10, 8, 1, 2);
  R(g, '#3b3832', 3, 5, 4); 
  R(g, '#f2c230', 11, 11, 3, 2); R(g, P.ol, 12, 11, 1, 2);
  R(g, P.ol, 5, 9, 6, 5); R(g, on ? '#ff8a2a' : '#2a1d16', 6, 10, 4, 3);
  if (on) R(g, '#ffd24a', 7, f ? 10 : 11, 2, 2);
  R(g, P.ol, 10, 0, 4, 5); R(g, '#6a655b', 11, 1, 2, 4); R(g, '#8a8478', 11, 1, 2);
  R(g, 'rgba(0,0,0,.3)', 2, 15, 13, 1);
  return c;
}
function sellerBase() {
  const [c, g] = mk();
  R(g, P.ol, 1, 2, 14, 13); R(g, '#8d98a6', 2, 3, 12, 11); R(g, '#b4bec9', 2, 3, 12, 1);
  R(g, '#6e7885', 2, 13, 12, 1);
  R(g, P.ol, 4, 4, 8, 6); R(g, '#20262d', 5, 5, 6, 4);
  R(g, '#f2c230', 7, 5, 2, 2); R(g, '#f2c230', 6, 7, 4); R(g, '#f2c230', 7, 8, 2);
  R(g, '#f2c230', 10, 11, 3, 3); R(g, '#fff0a0', 10, 11); R(g, P.ol, 11, 12);
  R(g, '#4fd16b', 3, 11);
  R(g, 'rgba(0,0,0,.3)', 2, 15, 13, 1);
  return c;
}

// ---------- worker, items, icons ----------
function worker(d, f) {
  const [c, g] = mk(), s = f ? 1 : 0;
  R(g, 'rgba(0,0,0,.3)', 4, 14, 8, 2);
  R(g, '#2b3a66', 5, 11, 2, 3 - s); R(g, '#2b3a66', 9, 11, 2, 2 + s);
  R(g, '#3a2a1a', 5, 13 - s, 2); R(g, '#3a2a1a', 9, 12 + s, 2);
  R(g, '#3f68b8', 4, 7, 8, 5); R(g, '#3f68b8', 3, 8, 1, 3); R(g, '#3f68b8', 12, 8, 1, 3);
  R(g, '#f2a030', 4, 9, 8);
  R(g, '#f0c090', 5, 3, 6, 5);
  if (d === 3) R(g, '#5a3a1a', 5, 4, 6, 4);
  if (d === 1) { R(g, '#222', 6, 5); R(g, '#222', 9, 5); }
  if (d === 0) R(g, '#222', 10, 5);
  if (d === 2) R(g, '#222', 5, 5);
  R(g, '#f2a030', 4, 1, 8, 3); R(g, '#d98820', 4, 3, 8, 1); R(g, '#ffd070', 6, 1, 3);
  return c;
}
function item(k) {
  const [c, g] = mk(5);
  const m = { iron_ore: ['#9aa6b4', '#d6dde6', '#5d6876'], copper_ore: ['#d9783a', '#f0b070', '#3fa890'] };
  const ing = { iron_ingot: ['#c9d1d9', '#eef2f5'], copper_ingot: ['#e08a4a', '#ffc88a'] };
  if (m[k]) { R(g, P.ol, 0, 1, 5, 4); R(g, P.ol, 1, 0, 3); R(g, m[k][0], 1, 1, 3, 3);
    R(g, m[k][1], 1, 1, 2); R(g, m[k][2], 1, 3, 3); }
  else { R(g, P.ol, 0, 1, 5, 3); R(g, ing[k][0], 1, 2, 3); R(g, ing[k][1], 1, 1, 3); }
  return c;
}
function eraseIcon() {
  const [c, g] = mk();
  for (let i = 0; i < 12; i++) { R(g, '#e0572b', 2 + i, 2 + i, 2); R(g, '#e0572b', 12 - i, 2 + i, 2); }
  return c;
}

export const SP = {};
const four = fn => [0, 1, 2, 3].map(fn);
SP.grass = four(i => grass(i * 17 + 1));
SP.dirt = four(i => dirt(i * 23 + 3));
SP.iron = ore(5, ['#9aa6b4', '#d6dde6', '#5d6876']);
SP.copper = ore(6, ['#d9783a', '#f0b070', '#3fa890']);
SP.water = four(water);
SP.conv = four(d => four(f => rot(conv(f), d)));
SP.miner = four(d => [0, 1, 2].map(f => nub(minerBase(f), d)));
SP.furnace = four(d => [0, 1, 2].map(f => nub(furnaceBase(f), d)));
SP.seller = sellerBase();
SP.player = four(d => [0, 1].map(f => worker(d, f)));
SP.item = Object.fromEntries(['iron_ore', 'copper_ore', 'iron_ingot', 'copper_ingot'].map(k => [k, item(k)]));
SP.erase = eraseIcon();
