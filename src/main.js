import { SP, T } from './sprites.js';
import { World, W, H, WA, IRON, DX, DY, DEFS, ITEMS } from './world.js';

const S = innerWidth < 1000 ? 2 : 3;                 // integer pixel scale
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
let vw, vh;
function resize() {
  vw = Math.ceil(innerWidth / S); vh = Math.ceil(innerHeight / S);
  cv.width = vw; cv.height = vh; cv.style.width = vw * S + 'px'; cv.style.height = vh * S + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();

const world = new World();
const pl = { x: 24.5 * T, y: 16.5 * T, d: 1, mv: false, t: 0 };
const inv = {}, CAP = 40, keys = new Set(), cam = { x: 0, y: 0 };
const TOOLS = ['conveyor', 'miner', 'furnace', 'seller', 'erase'];
let tool = 'conveyor', dir = 0, hover = null, down = 0, last = null, cd = 0, tt = 0;

const spr = (k, d = 0, f = 0) => k === 'conveyor' ? SP.conv[d][f & 3] : k === 'seller' ? SP.seller
  : k === 'erase' ? SP.erase : SP[k][d][f];
const total = () => Object.values(inv).reduce((a, b) => a + b, 0);
function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; tt = 2.5; }

// ---------- UI ----------
const bar = $('hotbar');
TOOLS.forEach((k, i) => {
  const b = document.createElement('div'); b.className = 'slot'; b.dataset.k = k;
  b.innerHTML = `<span class="k">${i + 1}</span>`;
  const ic = document.createElement('canvas'); ic.width = ic.height = T;
  ic.getContext('2d').drawImage(spr(k, 0, k === 'conveyor' ? 0 : 2), 0, 0); b.append(ic);
  b.insertAdjacentHTML('beforeend', `<span class="n">${k === 'erase' ? 'Remove' : DEFS[k].n}</span>` +
    `<span class="c">${k === 'erase' ? '50% back' : '$' + DEFS[k].cost}</span>`);
  b.onclick = () => select(k); bar.append(b);
});
function select(k) { tool = k; [...bar.children].forEach(b => b.classList.toggle('sel', b.dataset.k === k)); }
select('conveyor');

// ---------- input ----------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys.add(k);
  if (k >= '1' && k <= '5') select(TOOLS[k - 1]);
  if (k === 'r') dir = (dir + 1) % 4;
  if (k === ' ') { e.preventDefault(); handMine(); }
  if (k === 'e') handSell();
  if (k.startsWith('arrow')) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

const tileAt = e => ({ x: Math.floor((e.clientX / S + cam.x) / T), y: Math.floor((e.clientY / S + cam.y) / T) });
cv.addEventListener('mousedown', e => { down = e.button === 2 ? 2 : 1; last = null; const t = tileAt(e); act(t.x, t.y, true); });
cv.addEventListener('mousemove', e => {
  const t = tileAt(e), ch = !hover || hover.x !== t.x || hover.y !== t.y; hover = t;
  if (down && ch) act(t.x, t.y, false);
});
cv.addEventListener('mouseleave', () => hover = null);
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mouseup', () => { down = 0; last = null; });

const hitsPlayer = (x, y) => pl.x + 4 > x * T && pl.x - 4 < x * T + T && pl.y > y * T && pl.y - 4 < y * T + T;
function act(x, y, first) {
  if (down === 2 || tool === 'erase') { world.remove(x, y); return; }
  if (tool !== 'conveyor' && hitsPlayer(x, y)) { if (first) toast('Move out of the way first'); return; }
  if (tool === 'conveyor' && last && (last.x !== x || last.y !== y)) {   // drag = auto-route belts
    const d = DX.findIndex((v, i) => v === x - last.x && DY[i] === y - last.y);
    if (d >= 0) { dir = d; const p = world.at(last.x, last.y); if (p && p.k === 'conveyor') p.d = d; }
  }
  const e = world.place(tool, x, y, dir);
  if (e && first) toast(e);
  last = { x, y };
}

// ---------- player ----------
const solid = (tx, ty) => {
  if (tx < 0 || ty < 0 || tx >= W || ty >= H || world.t[ty][tx] === WA) return true;
  const b = world.at(tx, ty); return !!b && b.k !== 'conveyor';
};
const free = (x, y) => ![[x - 4, y - 4], [x + 4, y - 4], [x - 4, y], [x + 4, y]]
  .some(([a, b]) => solid(Math.floor(a / T), Math.floor(b / T)));
function tryMove(dx, dy) { if (free(pl.x + dx, pl.y + dy)) { pl.x += dx; pl.y += dy; } }
function move(dt) {
  let dx = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
  let dy = (keys.has('s') || keys.has('arrowdown')) - (keys.has('w') || keys.has('arrowup'));
  pl.mv = !!(dx || dy); if (!pl.mv) return;
  if (dx && dy) { dx *= .7071; dy *= .7071; }
  pl.d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3);
  tryMove(dx * 64 * dt, 0); tryMove(0, dy * 64 * dt); pl.t += dt;
}
function handMine() {
  if (cd > 0) return;
  const cx = pl.x / T, cy = (pl.y - 4) / T; let best = null, bd = 2;
  for (let y = Math.floor(cy) - 2; y <= Math.floor(cy) + 2; y++)
    for (let x = Math.floor(cx) - 2; x <= Math.floor(cx) + 2; x++) {
      const t = world.terr(x, y);
      if (t >= IRON && !world.at(x, y)) { const d = Math.hypot(x + .5 - cx, y + .5 - cy); if (d < bd) { bd = d; best = t; } }
    }
  if (!best) return toast('Stand next to an ore deposit, then press Space');
  if (total() >= CAP) return toast('Hands full: sell at a Seller (E)');
  const k = best === IRON ? 'iron_ore' : 'copper_ore'; inv[k] = (inv[k] || 0) + 1; cd = .3;
}
function handSell() {
  const cx = pl.x / T, cy = (pl.y - 4) / T; let near = false;
  for (let y = Math.floor(cy) - 3; y <= Math.floor(cy) + 3; y++)
    for (let x = Math.floor(cx) - 3; x <= Math.floor(cx) + 3; x++) {
      const b = world.at(x, y); if (b && b.k === 'seller' && Math.hypot(x + .5 - cx, y + .5 - cy) < 3.2) near = true;
    }
  if (!near) return toast('Stand next to a Seller to sell what you carry');
  const n = total(); if (!n) return toast('You are not carrying anything');
  for (const k in inv) { world.sell(k, inv[k]); delete inv[k]; }
  toast(`Sold ${n} items`);
}

// ---------- render ----------
const hv = (x, y) => (x * 7 + y * 13 + (x ^ y)) & 3;
function render() {
  const ct = world.time;
  cam.x = Math.round(vw >= W * T ? (W * T - vw) / 2 : Math.max(0, Math.min(W * T - vw, pl.x - vw / 2)));
  cam.y = Math.round(vh >= H * T ? (H * T - vh) / 2 : Math.max(0, Math.min(H * T - vh, pl.y - vh / 2)));
  ctx.fillStyle = '#2d6aa8'; ctx.fillRect(0, 0, vw, vh);
  const x0 = Math.max(0, Math.floor(cam.x / T)), x1 = Math.min(W - 1, Math.floor((cam.x + vw) / T));
  const y0 = Math.max(0, Math.floor(cam.y / T)), y1 = Math.min(H - 1, Math.floor((cam.y + vh) / T));
  const wf = Math.floor(ct * 2), cf = Math.floor(ct * 6) & 3;

  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = world.t[y][x], px = x * T - cam.x, py = y * T - cam.y;
    if (t === WA) {
      ctx.drawImage(SP.water[(wf + ((x + y) >> 1)) & 3], px, py);
      ctx.fillStyle = '#9fd0f0';
      if (world.terr(x, y - 1) !== WA) ctx.fillRect(px, py, T, 1);
      if (world.terr(x, y + 1) !== WA) ctx.fillRect(px, py + T - 1, T, 1);
      if (world.terr(x - 1, y) !== WA) ctx.fillRect(px, py, 1, T);
      if (world.terr(x + 1, y) !== WA) ctx.fillRect(px + T - 1, py, 1, T);
    } else {
      ctx.drawImage(t === 0 ? SP.grass[hv(x, y)] : t === 1 ? SP.dirt[hv(x, y)] : t === IRON ? SP.iron : SP.copper, px, py);
      if (world.terr(x, y + 1) === WA) {                        // earth lip above water
        ctx.fillStyle = '#7a5a3a'; ctx.fillRect(px, py + 13, T, 1);
        ctx.fillStyle = '#4e3820'; ctx.fillRect(px, py + 14, T, 2);
      }
    }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = world.b[y * W + x];
    if (b && b.k === 'conveyor') ctx.drawImage(SP.conv[b.d][cf], x * T - cam.x, y * T - cam.y);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = world.b[y * W + x];
    if (b && b.k === 'conveyor' && b.it) {
      let ox, oy;
      if (b.p < .5) { ox = -DX[b.f] * (.5 - b.p) * T; oy = -DY[b.f] * (.5 - b.p) * T; }
      else { ox = DX[b.d] * (b.p - .5) * T; oy = DY[b.d] * (b.p - .5) * T; }
      ctx.drawImage(SP.item[b.it], Math.round(x * T + 6 + ox - cam.x), Math.round(y * T + 6 + oy - cam.y));
    }
  }
  const prow = Math.max(y0, Math.min(y1, Math.floor(pl.y / T)));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const m = world.b[y * W + x];
      if (m && m.k !== 'conveyor') {
        const f = m.on ? Math.floor(ct * (m.k === 'miner' ? 6 : 8)) & 1 : 2;
        ctx.drawImage(spr(m.k, m.d, f), x * T - cam.x, y * T - cam.y);
      }
    }
    if (y === prow) ctx.drawImage(SP.player[pl.d][pl.mv ? Math.floor(pl.t * 8) & 1 : 0],
      Math.round(pl.x - 8 - cam.x), Math.round(pl.y - 14 - cam.y));
  }
  for (const p of world.parts) {
    ctx.globalAlpha = Math.max(0, p.a) * .7; ctx.fillStyle = p.big ? '#b9b6ae' : '#c9b99a';
    const s = (p.big ? 2 : 1) + Math.floor((1 - p.a) * 3);
    ctx.fillRect(Math.round(p.x - cam.x), Math.round(p.y - cam.y), s, s);
  }
  ctx.globalAlpha = 1;
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < W && hover.y < H) {
    const px = hover.x * T - cam.x, py = hover.y * T - cam.y;
    ctx.globalAlpha = .6; ctx.drawImage(spr(tool, dir, tool === 'conveyor' ? cf : 2), px, py); ctx.globalAlpha = 1;
    if (tool !== 'erase' && world.err(tool, hover.x, hover.y)) { ctx.fillStyle = 'rgba(220,40,30,.4)'; ctx.fillRect(px, py, T, T); }
    ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1; ctx.strokeRect(px + .5, py + .5, T - 1, T - 1);
  }
}

// ---------- loop ----------
let prev = performance.now(), hudT = 0;
function hud() {
  $('money').textContent = '$' + Math.floor(world.money);
  const lines = Object.entries(inv).map(([k, n]) => `${ITEMS[k].n} x${n}`);
  $('inv').innerHTML = `Carrying ${total()}/${CAP}` + (lines.length ? '<br>' + lines.join('<br>') : '');
  $('stats').innerHTML = `Items sold: ${world.stats.sold}<br>Earned: $${world.stats.earned}`;
  $('dir').textContent = tool === 'erase' ? '' : 'Facing ' + '→↓←↑'[dir] + ' (R to rotate)';
}
function loop(now) {
  const dt = Math.min(.1, (now - prev) / 1000); prev = now;
  move(dt); cd -= dt; world.step(dt); render();
  if (tt > 0 && (tt -= dt) <= 0) $('toast').style.display = 'none';
  if ((hudT -= dt) <= 0) { hudT = .15; hud(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
