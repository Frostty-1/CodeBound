import { rng, T } from './util.js';

export const W = 48, H = 32;
export const PW = 16, PH = 16, PCOLS = W / PW, PROWS = H / PH;   // land is sold in 16x16 plots (3 x 2)
export const G = 0, D = 1, WA = 2, IRON = 3, COPPER = 4;
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];   // 0=E 1=S 2=W 3=N

export const ITEMS = {
  iron_ore: { n: 'Iron Ore', v: 4 }, iron_ingot: { n: 'Iron Ingot', v: 14 },
  copper_ore: { n: 'Copper Ore', v: 5 }, copper_ingot: { n: 'Copper Ingot', v: 18 },
  component: { n: 'Component', v: 48 }, wire: { n: 'Copper Wire', v: 12 }, circuit: { n: 'Circuit', v: 150 },
};
// The Assembler picks the first recipe whose ingredients it holds (circuit has priority).
const RECIPES = [
  { in: { component: 1, wire: 2 }, out: 'circuit', n: 1, time: 4 },
  { in: { iron_ingot: 2 }, out: 'component', n: 1, time: 2.5 },
  { in: { copper_ingot: 1 }, out: 'wire', n: 2, time: 1.5 },
];
const ING = new Set(RECIPES.flatMap(r => Object.keys(r.in)));
const SMELT = { iron_ore: 'iron_ingot', copper_ore: 'copper_ingot' };
const ORE = { [IRON]: 'iron_ore', [COPPER]: 'copper_ore' };
const ORECOL = { iron_ore: '#aab4c0', copper_ore: '#d9783a' };
export const DEFS = {
  conveyor: { n: 'Conveyor', cost: 2 }, miner: { n: 'Miner', cost: 50 },
  furnace: { n: 'Furnace', cost: 80 }, assembler: { n: 'Assembler', cost: 200 }, seller: { n: 'Seller', cost: 40 },
};
const rnd = Math.random;

function genTerrain(seed = 7) {
  const r = rng(seed);
  const t = Array.from({ length: H }, () => Array(W).fill(G));
  const blob = (cx, cy, rx, ry, v, ok) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + (r() - .5) * .35;
      if (d < 1 && ok(t[y][x])) t[y][x] = v;
    }
  };
  blob(7, 7, 6, 4, WA, () => true); blob(41, 25, 7, 4.5, WA, () => true); blob(44, 6, 3, 5, WA, () => true);
  for (let i = 0; i < 9; i++) blob(r() * W, r() * H, 2 + r() * 4, 2 + r() * 3, D, v => v === G);
  const land = v => v !== WA;
  blob(29, 15, 3, 2.4, IRON, land); blob(19, 21, 2.8, 2.4, COPPER, land); blob(33, 22, 2.5, 2, IRON, land);
  return t;
}

export class World {
  constructor() {
    this.t = genTerrain();
    this.b = new Array(W * H).fill(null);
    this.list = [];          // every building, for the simulation (no grid scan)
    this.ver = 0;            // bumped on any layout change; lets belts cache their shape
    this.money = 150; this.time = 0;
    this.parts = []; this.pops = [];
    this.stats = { sold: 0, earned: 0 };
    this.owned = [[false, true, false], [false, true, false]];   // middle column is yours at the start
    this.mult = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 1]));   // price multiplier per item
    this.log = [];                                                         // recent sales for income/min
  }
  isOwned(x, y) { return x >= 0 && y >= 0 && x < W && y < H && this.owned[Math.floor(y / PH)][Math.floor(x / PW)]; }
  landCost() { let n = 0; for (const r of this.owned) for (const v of r) if (v) n++; const bought = n - 2; return bought >= PCOLS * PROWS - 2 ? null : 250 * 2 ** bought; }
  buyLand(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return 'Out of bounds';
    const px = Math.floor(x / PW), py = Math.floor(y / PH);
    if (this.owned[py][px]) return 'You already own this land';
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.owned[py + b]?.[px + a])) return 'Buy land next to what you already own';
    const c = this.landCost(); if (this.money < c) return 'This plot costs $' + c;
    this.money -= c; this.owned[py][px] = true; return null;
  }
  upgradeCost(o) { return o.k === 'conveyor' || o.k === 'seller' || o.lv >= 3 ? -1 : DEFS[o.k].cost * o.lv; }
  upgrade(o) {
    const c = this.upgradeCost(o);
    if (c < 0) return o.lv >= 3 ? 'Already at max level' : 'This machine cannot be upgraded';
    if (this.money < c) return 'Upgrade costs $' + c;
    this.money -= c; o.lv++;
    for (let i = 0; i < 6; i++) this.fx(o.x * T + 8, o.y * T + 8, (rnd() - .5) * 40, -20 - rnd() * 14, 100, 1.5, '#ffe27a', 1, 0);
    return null;
  }
  price(item) { return Math.max(1, Math.round(ITEMS[item].v * this.mult[item])); }
  income() {
    const c = this.time - 60; while (this.log.length && this.log[0].t < c) this.log.shift();
    let s = 0; for (const e of this.log) s += e.v;
    return Math.round(s * 60 / Math.min(60, Math.max(this.time, 10)));
  }
  at(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? null : this.b[y * W + x]; }
  terr(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? WA : this.t[y][x]; }

  err(k, x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return 'Out of bounds';
    if (!this.isOwned(x, y)) return 'Locked land: buy it with the Land tool';
    const tt = this.t[y][x], o = this.b[y * W + x];
    if (tt === WA) return 'Cannot build on water';
    if (k === 'miner' && tt < IRON) return 'Miners must sit on an ore deposit';
    if (o) return o.k === 'conveyor' && k === 'conveyor' ? null : 'Tile occupied';
    return this.money < DEFS[k].cost ? 'Not enough money' : null;
  }
  place(k, x, y, d) {
    const e = this.err(k, x, y); if (e) return e;
    const o = this.b[y * W + x];
    if (o) { if (o.d !== d) { o.d = d; this.ver++; } return null; }   // re-rotate belt
    this.money -= DEFS[k].cost;
    const b = { k, x, y, d, f: d, lv: 1, it: null, p: 0, inb: [], inv: {}, out: [], cur: null, t: 0, on: false, sm: 0, em: 0, flash: 0, sv: -1, sh: null };
    this.b[y * W + x] = b; this.list.push(b); this.ver++;
    return null;
  }
  remove(x, y) {
    const o = this.at(x, y); if (!o) return;
    this.money += DEFS[o.k].cost >> 1;
    this.b[y * W + x] = null; this.list.splice(this.list.indexOf(o), 1); this.ver++;
  }
  // Belt shape from its neighbours: 0 straight, 1 right turn, 2 left turn (f = travel direction entering).
  shape(o) {
    if (o.sv === this.ver) return o.sh;
    const d = o.d;
    const feeds = (n) => n && (n.k === 'conveyor' || n.k === 'miner' || n.k === 'furnace' || n.k === 'assembler') && n.x + DX[n.d] === o.x && n.y + DY[n.d] === o.y;
    let sh = { t: 0, f: d };
    if (!feeds(this.at(o.x - DX[d], o.y - DY[d]))) {
      const sides = [(d + 1) % 4, (d + 3) % 4].filter(s => feeds(this.at(o.x + DX[s], o.y + DY[s])));
      if (sides.length === 1) { const f = (sides[0] + 2) % 4; sh = { t: d === (f + 1) % 4 ? 1 : 2, f }; }
    }
    o.sv = this.ver; o.sh = sh; return sh;
  }
  fx(x, y, vx, vy, g, dec, c, s0, gr) {
    if (this.parts.length < 300) this.parts.push({ x, y, vx, vy, g, a: 1, dec, c, s0, gr });
  }
  sell(item, n = 1, at = null) {
    let v = 0;                                         // every sale pushes that item's price down a little
    for (let i = 0; i < n; i++) { v += this.price(item); this.mult[item] = Math.max(.5, this.mult[item] - .015); }
    this.log.push({ t: this.time, v });
    this.money += v; this.stats.earned += v; this.stats.sold += n;
    if (at) {
      at.flash = .35; this.pops.push({ x: at.x * T + 8, y: at.y * T + 2, v, age: 0 });
      for (let i = 0; i < 4; i++) this.fx(at.x * T + 8, at.y * T + 7, (rnd() - .5) * 34, -24 - rnd() * 10, 120, 1.7, '#f2c230', 1, 0);
    }
  }
  give(src, item, d) {
    const n = this.at(src.x + DX[d], src.y + DY[d]); if (!n) return false;
    if (n.k === 'conveyor') {
      if (n.it || (n.d + 2) % 4 === d) return false;    // full, or head-on
      n.it = item; n.p = 0; n.f = d; return true;
    }
    if (n.k === 'furnace') {
      if (SMELT[item] && n.inb.length < 5) { n.inb.push(item); return true; } return false;
    }
    if (n.k === 'assembler') {
      if (ING.has(item) && (n.inv[item] || 0) < 6) { n.inv[item] = (n.inv[item] || 0) + 1; return true; } return false;
    }
    if (n.k === 'seller') { this.sell(item, 1, n); return true; }
    return false;
  }
  flush(o) { if (o.out.length && this.give(o, o.out[0], o.d)) o.out.shift(); }

  step(dt) {
    this.time += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {   // reverse = downstream first for belts laid in flow order
      const o = this.list[i], sp = 1 + (o.lv - 1) * .6;   // upgrades: level 2 = 1.6x speed, level 3 = 2.2x
      if (o.k === 'conveyor') {
        if (o.it) { o.p = Math.min(1, o.p + dt * 1.5); if (o.p >= 1 && this.give(o, o.it, o.d)) o.it = null; }
      } else if (o.k === 'miner') {
        o.on = o.out.length < 5;
        if (o.on) {
          o.t += dt * sp;
          if (o.t >= 2) {
            o.t = 0; const item = ORE[this.t[o.y][o.x]]; o.out.push(item);
            const ex = o.x * T + 8 + DX[o.d] * 5, ey = o.y * T + 8 + DY[o.d] * 5;
            for (let k = 0; k < 3; k++) this.fx(ex, ey, (rnd() - .5) * 30 + DX[o.d] * 12, -22 - rnd() * 12, 110, 1.6, ORECOL[item], 1, 0);
          }
          o.sm += dt;
          if (o.sm > .7) { o.sm = 0; this.fx(o.x * T + 8 + (rnd() - .5) * 4, o.y * T + 10, (rnd() - .5) * 8, -5, 0, 1.1, '#bfae8c', 1, 1); }
        }
        this.flush(o);
      } else if (o.k === 'furnace') {
        if (!o.cur && o.inb.length && o.out.length < 5) { o.cur = SMELT[o.inb.shift()]; o.t = 0; }
        o.on = !!o.cur;
        if (o.cur) {
          o.t += dt * sp; if (o.t >= 1.5) { o.out.push(o.cur); o.cur = null; }
          o.sm += dt; o.em += dt;
          if (o.sm > .3) { o.sm = 0; this.fx(o.x * T + 12 + (rnd() * 2 | 0), o.y * T, (rnd() - .5) * 6, -9, 0, .62, '#bdbab2', 2, 3); }
          if (o.em > .45) { o.em = 0; this.fx(o.x * T + 7 + rnd() * 3, o.y * T + 10, (rnd() - .5) * 10, -16, 0, 1.3, '#ffb23a', 1, 0); }
        }
        this.flush(o);
      } else if (o.k === 'assembler') {
        if (!o.cur && o.out.length < 5) {
          const r = RECIPES.find(r => Object.entries(r.in).every(([k, n]) => (o.inv[k] || 0) >= n));
          if (r) { for (const [k, n] of Object.entries(r.in)) o.inv[k] -= n; o.cur = r; o.t = 0; }
        }
        o.on = !!o.cur;
        if (o.cur) {
          o.t += dt * sp; if (o.t >= o.cur.time) { for (let k = 0; k < o.cur.n; k++) o.out.push(o.cur.out); o.cur = null; }
          o.sm += dt; if (o.sm > .5) { o.sm = 0; this.fx(o.x * T + 8 + (rnd() - .5) * 6, o.y * T + 9, (rnd() - .5) * 14, -14 - rnd() * 8, 60, 1.8, '#ffd24a', 1, 0); }
        }
        this.flush(o);
      } else if (o.k === 'seller' && o.flash > 0) o.flash -= dt;
    }
    for (const k in this.mult) if (this.mult[k] < 1) this.mult[k] = Math.min(1, this.mult[k] + .02 * dt);   // prices recover
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.a -= p.dec * dt; }
    this.parts = this.parts.filter(p => p.a > 0);
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter(p => p.age < 1);
  }
}
