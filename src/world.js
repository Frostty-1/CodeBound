import { rng } from './sprites.js';

export const W = 48, H = 32;
export const G = 0, D = 1, WA = 2, IRON = 3, COPPER = 4;
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];   // 0=E 1=S 2=W 3=N

export const ITEMS = {
  iron_ore: { n: 'Iron Ore', v: 4 }, iron_ingot: { n: 'Iron Ingot', v: 14 },
  copper_ore: { n: 'Copper Ore', v: 5 }, copper_ingot: { n: 'Copper Ingot', v: 18 },
};
const SMELT = { iron_ore: 'iron_ingot', copper_ore: 'copper_ingot' };
const ORE = { [IRON]: 'iron_ore', [COPPER]: 'copper_ore' };
export const DEFS = {
  conveyor: { n: 'Conveyor', cost: 2 }, miner: { n: 'Miner', cost: 50 },
  furnace: { n: 'Furnace', cost: 80 }, seller: { n: 'Seller', cost: 40 },
};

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
    this.money = 150; this.time = 0; this.parts = [];
    this.stats = { sold: 0, earned: 0 };
  }
  at(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? null : this.b[y * W + x]; }
  terr(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? WA : this.t[y][x]; }

  err(k, x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return 'Out of bounds';
    const tt = this.t[y][x], o = this.b[y * W + x];
    if (tt === WA) return 'Cannot build on water';
    if (k === 'miner' && tt < IRON) return 'Miners must sit on an ore deposit';
    if (o) return o.k === 'conveyor' && k === 'conveyor' ? null : 'Tile occupied';
    return this.money < DEFS[k].cost ? 'Not enough money' : null;
  }
  place(k, x, y, d) {
    const e = this.err(k, x, y); if (e) return e;
    const o = this.b[y * W + x];
    if (o) { o.d = d; return null; }                    // re-rotate belt
    this.money -= DEFS[k].cost;
    this.b[y * W + x] = { k, x, y, d, f: d, it: null, p: 0, inb: [], out: [], cur: null, t: 0, on: false, sm: 0 };
    return null;
  }
  remove(x, y) {
    const o = this.at(x, y); if (!o) return;
    this.money += DEFS[o.k].cost >> 1; this.b[y * W + x] = null;
  }
  sell(item, n = 1) {
    const v = ITEMS[item].v * n;
    this.money += v; this.stats.earned += v; this.stats.sold += n;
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
    if (n.k === 'seller') { this.sell(item); return true; }
    return false;
  }
  flush(o) { if (o.out.length && this.give(o, o.out[0], o.d)) o.out.shift(); }

  step(dt) {
    this.time += dt;
    for (const o of this.b) {
      if (!o) continue;
      if (o.k === 'conveyor') {
        if (o.it) { o.p = Math.min(1, o.p + dt * 1.5); if (o.p >= 1 && this.give(o, o.it, o.d)) o.it = null; }
      } else if (o.k === 'miner') {
        o.on = o.out.length < 5;
        if (o.on) { o.t += dt; if (o.t >= 2) { o.t = 0; o.out.push(ORE[this.t[o.y][o.x]]); } }
        this.flush(o);
      } else if (o.k === 'furnace') {
        if (!o.cur && o.inb.length && o.out.length < 5) { o.cur = SMELT[o.inb.shift()]; o.t = 0; }
        o.on = !!o.cur;
        if (o.cur) { o.t += dt; if (o.t >= 1.5) { o.out.push(o.cur); o.cur = null; } }
        this.flush(o);
      }
      if (o.on) {
        const f = o.k === 'furnace'; o.sm += dt;
        if (o.sm > (f ? .3 : .7)) { o.sm = 0;
          this.parts.push({ x: o.x * 16 + (f ? 12 : 4) + (Math.random() * 2 | 0), y: o.y * 16 + (f ? 0 : 1),
            vx: (Math.random() - .5) * 6, a: 1, big: f }); }
      }
    }
    for (const p of this.parts) { p.y -= (p.big ? 9 : 6) * dt; p.x += p.vx * dt; p.a -= dt / 1.6; }
    this.parts = this.parts.filter(p => p.a > 0);
  }
}
