import { T } from './util.js';

const mk = (s = T) => {
  const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g];
};
const R = (g, col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
const rot = (src, d) => { const [c, g] = mk(); g.translate(8, 8); g.rotate(d * Math.PI / 2); g.translate(-8, -8); g.drawImage(src, 0, 0); return c; };
const flipY = src => { const [c, g] = mk(); g.translate(0, T); g.scale(1, -1); g.drawImage(src, 0, 0); return c; };
const flipX = src => { const [c, g] = mk(); g.translate(T, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); return c; };

// shared machine palette: warm outline, orange/yellow paint, steel, stone
const OL = '#201a15', OR1 = '#f0a64a', OR2 = '#d9822b', OR3 = '#a85f1c', YL = '#f2c230';
const ST1 = '#b4bec9', ST2 = '#8d98a6', ST3 = '#6e7885', SHADOW = 'rgba(0,0,0,.3)';
// belt palette
const RD = '#1f2126', RL = '#555a63', RS = '#33363c', BELT = '#3b3e45', MK = '#6a707a', MK2 = '#4a4f58';

// ---------- conveyors ----------
const chevs = f => {                       // east-pointing chevrons, 4 frames, 16px loop
  const a = [];
  for (let k = 0; k < 2; k++) for (let dy = 0; dy < 8; dy++) {
    const x = (f * 4 + k * 8 + Math.min(dy, 7 - dy)) % 16; a.push([x, 4 + dy, (x + 1) % 16]);
  }
  return a;
};
function conv(f) {
  const [c, g] = mk();
  R(g, RD, 0, 0, 16, 16); R(g, RL, 0, 1, 16); R(g, RL, 0, 14, 16); R(g, RS, 0, 2, 16); R(g, BELT, 0, 3, 16, 11);
  for (const [x, y, x2] of chevs(f)) { R(g, MK, x, y); R(g, MK2, x2, y); }
  return c;
}
function cornerR(f) {                      // east -> south turn; other turns are rotations/flips of this
  const [c, g] = mk();
  R(g, BELT, 0, 0, 16, 16);
  R(g, RD, 0, 0, 16); R(g, RD, 15, 0, 1, 16);
  R(g, RL, 0, 1, 15); R(g, RL, 14, 1, 1, 15);
  R(g, RS, 0, 2, 14); R(g, RS, 13, 2, 1, 14);
  g.clearRect(15, 0, 1, 1);                                   // rounded outer corner
  R(g, RD, 0, 14, 2, 2); R(g, RL, 1, 14);                     // inner post joins the two straight rails
  for (const [x, y, x2] of chevs(f)) {
    if (x <= 5) { R(g, MK, x, y); if (x2 <= 5) R(g, MK2, x2, y); }
    const X = 15 - y;                                         // same chevrons rotated to point south
    if (x >= 10) R(g, MK, X, x);
    if (x2 >= 10) R(g, MK2, X, x2);
  }
  return c;
}

// ---------- machines ----------
const NUB = (() => { const [c, g] = mk(); R(g, '#2a2c31', 13, 6, 3, 4); R(g, YL, 15, 7, 1, 2); return c; })();
const nub = (src, d) => { const [c, g] = mk(); g.drawImage(src, 0, 0); g.drawImage(rot(NUB, d), 0, 0); return c; };

function minerBase(f) {                    // 0-3 drilling, 4 idle
  const [c, g] = mk(), act = f < 4, e = f === 2 || f === 3 ? 1 : 0;
  R(g, OL, 3, 0, 10, 1); R(g, OL, 3, 0, 2, 5); R(g, OL, 11, 0, 2, 5);           // derrick
  R(g, YL, 3, 0, 2, 1); R(g, YL, 11, 0, 2, 1); R(g, ST2, 7, 1, 2, 2); R(g, OL, 7, 3, 2, 1);
  R(g, OL, 1, 4, 14, 11); R(g, OR2, 2, 5, 12, 9); R(g, OR1, 2, 5, 12); R(g, OR3, 2, 13, 12);
  for (let i = 0; i < 12; i += 4) { R(g, YL, 2 + i, 11, 2, 2); R(g, OL, 4 + i, 11, 2, 2); }
  R(g, OL, 5, 6, 6, 5); R(g, '#0f0e0d', 6, 7, 4, 3);                            // shaft
  R(g, ST1, 7, 2, 2, 5 + e); R(g, ST3, 6, 7 + e, 4); R(g, ST1, 7, 8 + e, 2);    // rod + drill head
  if (act && e) { R(g, '#bfae8c', 6, 9); R(g, '#bfae8c', 9, 9); }
  const gc = act && (f & 1) ? ST1 : ST2;                                        // gear
  if (act && (f & 1)) { R(g, gc, 2, 6); R(g, gc, 4, 6); R(g, gc, 3, 7); R(g, gc, 2, 8); R(g, gc, 4, 8); }
  else { R(g, gc, 3, 6); R(g, gc, 2, 7, 3); R(g, gc, 3, 8); }
  R(g, OL, 3, 7);
  R(g, act ? (f & 1 ? '#ff5030' : '#a83a22') : '#5a2a20', 12, 6);              // lamp
  R(g, OR3, 11, 8, 3); R(g, OR3, 11, 9, 3);
  R(g, SHADOW, 2, 15, 13);
  return c;
}
const FLAME = [[ '.o..', 'oyo.', 'owyo' ], [ '..o.', '.oyo', 'oyyo' ], [ '.o.o', 'oyoo', 'oywo' ], [ 'o...', 'ooyo', 'oyyo' ]];
function furnaceBase(f) {                  // 0-3 burning, 4 cold
  const [c, g] = mk(), on = f < 4;
  R(g, OL, 1, 3, 14, 12); R(g, '#7d776b', 2, 4, 12, 10); R(g, '#9a9486', 2, 4, 12);
  R(g, '#625d53', 2, 7, 12); R(g, '#625d53', 2, 10, 12); R(g, '#625d53', 6, 4, 1, 3); R(g, '#625d53', 10, 8, 1, 2); R(g, '#625d53', 4, 11, 1, 3);
  R(g, '#3b3832', 3, 5, 4); R(g, '#3b3832', 3, 6, 4);
  R(g, YL, 11, 11, 3, 2); R(g, OL, 12, 11, 1, 2);
  R(g, OL, 5, 9, 6, 6); R(g, on ? '#7a2a0e' : '#14100d', 6, 10, 4, 4);
  if (on) {
    const col = { o: '#ff8a2a', y: '#ffd24a', w: '#fff0a0' };
    FLAME[f].forEach((row, j) => [...row].forEach((ch, i) => { if (col[ch]) R(g, col[ch], 6 + i, 11 + j); }));
    R(g, '#e07a22', 6, 14, 4);
  } else R(g, '#4a2a1a', 7, 13);
  R(g, OL, 10, 0, 4, 5); R(g, on ? '#4a443c' : '#6a655b', 11, 1, 2, 4); R(g, '#8a8478', 11, 1, 2);
  R(g, SHADOW, 2, 15, 13);
  return c;
}
function assemblerBase(f) {               // 0-3 working, 4 idle
  const [c, g] = mk(), act = f < 4, a = act ? [0, 2, 4, 2][f] : 0;
  R(g, OL, 1, 3, 14, 12); R(g, ST2, 2, 4, 12, 10); R(g, ST1, 2, 4, 12); R(g, ST3, 2, 13, 12);
  R(g, OL, 2, 1, 12, 2); R(g, '#3a3f47', 3, 1, 10);                              // overhead rail
  R(g, OR2, 3 + a, 1, 4, 2); R(g, OR1, 3 + a, 1, 4); R(g, ST3, 4 + a, 3, 2, 3);    // carriage + arm
  R(g, OR3, 3 + a, 6, 4, 1);                                                      // gripper
  R(g, OL, 3, 7, 10, 4); R(g, '#20262d', 4, 8, 8, 2);                             // work plate
  R(g, ST1, 5 + (act ? a / 2 | 0 : 1), 8, 4, 2);                                  // the part being built
  if (act && f === 2) { R(g, '#fff0a0', 6 + a, 7); R(g, '#ffd24a', 7 + a, 7); }
  for (let i = 0; i < 12; i += 4) { R(g, YL, 2 + i, 11, 2, 2); R(g, OL, 4 + i, 11, 2, 2); }
  R(g, act ? '#6fe38a' : '#2f7a40', 12, 5, 2, 2);                                 // status light
  R(g, SHADOW, 2, 15, 13);
  return c;
}
function landIcon() {
  const [c, g] = mk();
  R(g, '#4a7d37', 1, 12, 14, 3); R(g, '#7c5f3f', 1, 14, 14, 1);
  R(g, OL, 4, 2, 2, 11); R(g, '#b08a55', 4, 3, 1, 9);                             // survey stake
  R(g, OL, 6, 2, 8, 6); R(g, YL, 7, 3, 6, 4); R(g, OL, 9, 4, 2, 2);               // flag
  return c;
}
function upgradeIcon() {
  const [c, g] = mk();
  [[7, 0, 2], [6, 1, 4], [5, 2, 6], [4, 3, 8], [3, 4, 10]].forEach(([x, y, w]) => R(g, OL, x, y, w));
  [[7, 1, 2], [6, 2, 4], [5, 3, 6], [4, 4, 8]].forEach(([x, y, w]) => R(g, YL, x, y, w));
  R(g, OL, 5, 5, 6, 7); R(g, YL, 6, 5, 4, 6);
  R(g, OL, 2, 12, 12, 3); R(g, OR2, 3, 13, 10); R(g, OR1, 3, 12, 10, 1);
  return c;
}
function sellerBase(f) {                   // 0 idle, 1 delivering
  const [c, g] = mk();
  R(g, OL, 1, 2, 14, 13); R(g, ST2, 2, 3, 12, 11); R(g, ST1, 2, 3, 12); R(g, ST3, 2, 13, 12);
  R(g, YL, 2, 4, 2, 1); R(g, OL, 4, 4, 2, 1); R(g, YL, 6, 4, 2, 1); R(g, OL, 8, 4, 2, 1); R(g, YL, 10, 4, 2, 1);
  R(g, OL, 4, 5, 8, 6); R(g, f ? '#3a4650' : '#20262d', 5, 6, 6, 4);
  const a = f ? '#ffe27a' : YL;
  R(g, a, 7, 6, 2, 2); R(g, a, 6, 8, 4); R(g, a, 7, 9, 2);
  R(g, YL, 10, 11, 3, 3); R(g, '#fff0a0', 10, 11); R(g, OL, 11, 12);
  R(g, f ? '#6fe38a' : '#2f7a40', 3, 11, 2, 2);
  R(g, SHADOW, 2, 15, 13);
  return c;
}

// ---------- robot ----------
const BC = { o: '#171D27', b: '#8EDFFF', s: '#5BA9CE', w: '#F1F3F5', g: '#A9BBC9', h: '#F1F3F5' };
const paint = (g, rows, y0, x0 = 0) => rows.forEach((row, j) => {
  for (let i = 0; i < row.length; i++) if (BC[row[i]]) R(g, BC[row[i]], x0 + i, y0 + j);
});
const HD = m => '..o' + m + 'o..', BD = m => '....o' + m + 'o....', HS = m => '...o' + m + 'o...', BS = m => '.....o' + m + 'o.....';
const TOP = '..oooooooooooo..';
const V = {
  down: { ant: ['.......ww.......', '.......oo.......'],
    head: [TOP, HD('bhhbbbbbbs'), HD('bbbbbbbbbs'), HD('boooooooos'), HD('bobboobbos'), HD('boooooooos'), HD('ssssssssss')],
    body: ['....oooooooo....', BD('hbbbbs'), BD('bwwbbs'), BD('ssssss')] },
  up: { ant: ['.......ww.......', '.......oo.......'],
    head: [TOP, HD('bhhbbbbbbs'), HD('bbbbbbbbbs'), HD('bbbbbbbbbs'), HD('bgogogobbs'), HD('bbbbbbbbbs'), HD('ssssssssss')],
    body: ['....oooooooo....', BD('hbbbbs'), BD('bggggs'), BD('ssssss')] },
  right: { ant: ['......ww........', '......oo........'],
    head: ['...oooooooooo...', HS('hhbbbbbs'), HS('bbbbbbbs'), HS('bbbboooo'), HS('bbbbobbo'), HS('bbbboooo'), HS('ssssssss')],
    body: ['.....oooooo.....', BS('hbbs'), BS('bbww'), BS('ssss')] },
};
const leg = (g, x, l, fx, dark) => { R(g, BC.o, x, 12 - l, 3, 2); if (!dark) R(g, BC.g, x + 1, 12 - l, 1, 2); R(g, BC.o, x + fx, 14 - l, 4); };
function bot(view, walk, ph, blink) {
  const [c, g] = mk(), v = V[view], side = view === 'right';
  R(g, SHADOW, 3, 15, 10);
  const dy = walk && !(ph & 1) ? 1 : 0, sw = walk ? [1, 0, -1, 0][ph] : 0;
  if (!side) {
    const l = walk ? [[0, 1], [0, 0], [1, 0], [0, 0]][ph] : [0, 0];
    leg(g, 4, l[0], -1); leg(g, 9, l[1], -1);
  } else {
    leg(g, walk ? [4, 6, 8, 6][ph] : 5, walk ? [0, 1, 0, 0][ph] : 0, 0, true);
    leg(g, walk ? [8, 6, 4, 6][ph] : 8, walk ? [0, 0, 0, 1][ph] : 0, 0, false);
  }
  paint(g, v.body, 9 + dy);
  if (!side) { paint(g, ['og', 'ob', 'oo'], 10 + dy + sw, 2); paint(g, ['go', 'bo', 'oo'], 10 + dy - sw, 12); }
  else paint(g, ['og', 'ob', 'oo'], 10 + dy, 6 + sw);
  paint(g, v.head.map((r, i) => blink && i === 4 && view !== 'up' ? v.head[3] : r), 2 + dy);
  paint(g, v.ant.map(r => blink && view === 'up' ? r.replace(/w/g, 'b') : r), dy);
  return c;
}

// ---------- items & icons ----------
function item(k) {
  const [c, g] = mk(5);
  const m = { iron_ore: ['#9aa6b4', '#d6dde6', '#5d6876'], copper_ore: ['#d9783a', '#f0b070', '#3fa890'] };
  const ing = { iron_ingot: ['#c9d1d9', '#eef2f5'], copper_ingot: ['#e08a4a', '#ffc88a'] };
  if (m[k]) { R(g, OL, 0, 1, 5, 4); R(g, OL, 1, 0, 3); R(g, m[k][0], 1, 1, 3, 3); R(g, m[k][1], 1, 1, 2); R(g, m[k][2], 1, 3, 3); }
  else if (ing[k]) { R(g, OL, 0, 1, 5, 3); R(g, ing[k][0], 1, 2, 3); R(g, ing[k][1], 1, 1, 3); }
  else if (k === 'component') { R(g, OL, 0, 0, 5, 5); R(g, ST1, 1, 1, 3, 3); R(g, OR2, 2, 2); R(g, '#eef2f5', 1, 1); }
  else if (k === 'wire') { R(g, OL, 0, 0, 5, 5); R(g, '#e08a4a', 1, 1, 3, 3); R(g, OL, 2, 2); R(g, '#ffc88a', 1, 1); }
  else { R(g, OL, 0, 0, 5, 5); R(g, '#2f7a40', 1, 1, 3, 3); R(g, YL, 2, 2); R(g, '#9fe3a8', 1, 3); R(g, '#9fe3a8', 3, 1); }
  return c;
}
function eraseIcon() {
  const [c, g] = mk();
  for (let i = 0; i < 12; i++) { R(g, OL, 1 + i, 1 + i, 4); R(g, OL, 11 - i, 1 + i, 4); }
  for (let i = 0; i < 12; i++) { R(g, '#e0572b', 2 + i, 2 + i, 2); R(g, '#e0572b', 12 - i, 2 + i, 2); }
  return c;
}

export const SP = {};
const four = fn => [0, 1, 2, 3].map(fn);
SP.conv = four(d => four(f => rot(conv(f), d)));
SP.cornerR = four(d => four(f => rot(cornerR(f), d)));
SP.cornerL = four(d => four(f => rot(flipY(cornerR(f)), d)));
SP.miner = four(d => [0, 1, 2, 3, 4].map(f => nub(minerBase(f), d)));
SP.furnace = four(d => [0, 1, 2, 3, 4].map(f => nub(furnaceBase(f), d)));
SP.assembler = four(d => [0, 1, 2, 3, 4].map(f => nub(assemblerBase(f), d)));
SP.land = landIcon();
SP.upgrade = upgradeIcon();
SP.seller = [sellerBase(0), sellerBase(1)];
SP.bot = {};
for (const v of ['down', 'up', 'right']) SP.bot[v] = { idle: [0, 1].map(b => bot(v, false, 0, b)), walk: four(p => bot(v, true, p, 0)) };
SP.bot.left = { idle: SP.bot.right.idle.map(flipX), walk: SP.bot.right.walk.map(flipX) };
SP.item = Object.fromEntries(['iron_ore', 'copper_ore', 'iron_ingot', 'copper_ingot', 'component', 'wire', 'circuit'].map(k => [k, item(k)]));
SP.erase = eraseIcon();
