import { T } from './util.js';
import { W, H, WA } from './world.js';

export const SPEED = 72;   // art pixels per second
export const STRIDE = 6;   // art pixels walked per animation frame
const HW = 4, HH = 4, EPS = 1e-4;   // hitbox: 8 wide, 4 tall, anchored at the feet

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y; this.face = 'down'; this.moving = false; this.dist = 0;
  }
  solid(w, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || w.t[ty][tx] === WA) return true;
    const b = w.at(tx, ty);
    return !!b && b.k !== 'conveyor';
  }
  free(w, x, y) {
    const l = Math.floor((x - HW) / T), r = Math.floor((x + HW - EPS) / T);
    const t = Math.floor((y - HH) / T), b = Math.floor((y - EPS) / T);
    return !(this.solid(w, l, t) || this.solid(w, r, t) || this.solid(w, l, b) || this.solid(w, r, b));
  }
  // Move along ONE axis; stops flush against obstacles. Returns distance moved.
  step(w, dx, dy, nudge) {
    const len = Math.abs(dx + dy); if (!len) return 0;
    const sx = Math.sign(dx), sy = Math.sign(dy);
    let left = len, moved = 0;
    while (left > 1e-9) {
      const s = Math.min(left, 1);
      if (this.free(w, this.x + sx * s, this.y + sy * s)) { this.x += sx * s; this.y += sy * s; moved += s; left -= s; continue; }
      let lo = 0, hi = s;
      for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (this.free(w, this.x + sx * m, this.y + sy * m)) lo = m; else hi = m; }
      this.x += sx * lo; this.y += sy * lo; moved += lo; left -= lo;
      if (nudge) moved += this.nudge(w, sx, sy, left);
      break;
    }
    return moved;
  }
  // Slide around a tile corner clipped by up to 3px instead of stopping dead.
  nudge(w, sx, sy, left) {
    const px = sy !== 0 ? 1 : 0, py = sx !== 0 ? 1 : 0;
    for (let off = 1; off <= 3; off++) for (const sg of [1, -1]) {
      if (!this.free(w, this.x + px * sg * off + sx, this.y + py * sg * off + sy)) continue;
      const m = Math.min(off, left);
      if (this.free(w, this.x + px * sg * m, this.y + py * sg * m)) { this.x += px * sg * m; this.y += py * sg * m; return m; }
    }
    return 0;
  }
  update(w, dt, ix, iy) {
    this.moving = false;
    const len = Math.hypot(ix, iy); if (!len) return;
    const dx = ix / len, dy = iy / len, v = SPEED * dt;          // normalised: diagonals are not faster
    const m = this.step(w, dx * v, 0, dy === 0) + this.step(w, 0, dy * v, dx === 0);
    this.face = ix !== 0 ? (ix > 0 ? 'right' : 'left') : (iy > 0 ? 'down' : 'up');
    if (m > 1e-4) { this.moving = true; this.dist += m; }
  }
}
