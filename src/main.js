import { T } from './util.js';
import { SP } from './sprites.js';
import { buildTerrain } from './terrain.js';
import { World, W, H, IRON, DX, DY, DEFS, ITEMS, PW, PH, PCOLS, PROWS } from './world.js';
import { Player, STRIDE } from './player.js';
import { initCode } from './code.js';

const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');

// ---- display: integer art-pixel scale on real device pixels ----
// The canvas is drawn at device resolution, and everything is snapped to 1/PS of an art pixel.
// Movement therefore advances in single screen pixels instead of 3-pixel jumps.
const dpr = window.devicePixelRatio || 1;
let PS = 3, vw = 0, vh = 0;
function resize() {
  const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
  PS = Math.max(2, Math.round(w / 640));
  cv.width = w; cv.height = h; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  vw = w / PS; vh = h / PS;
  ctx.setTransform(PS, 0, 0, PS, 0, 0); ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();
const snap = v => Math.round(v * PS) / PS;

const world = new World();
const TERR = buildTerrain(world);
const pl = new Player(24.5 * T, 16.5 * T);
const inv = {}, CAP = 40, held = new Set(), cam = { x: 0, y: 0 };
const TOOLS = ['conveyor', 'miner', 'furnace', 'assembler', 'seller', 'upgrade', 'land', 'erase'];
const TIPS = {
  conveyor: 'Conveyor: drag to lay a belt. Belts turn corners on their own.',
  miner: 'Miner: sits on ore and pushes it out the way it faces.',
  furnace: 'Furnace: smelts ore into ingots. Feed it with a belt.',
  assembler: 'Assembler: makes components, wire and circuits. Give each ingredient its own belt.',
  upgrade: 'Upgrade: click a miner, furnace or assembler to make it faster (levels 1-3). Your C++ can do this too.',
  land: 'Land: click a locked plot next to yours to buy it.',
  seller: 'Seller: buys whatever arrives. Stand next to it and press E to sell your hands.',
  erase: 'Remove: click a building to take it down for a 50% refund.',
};
let tool = 'conveyor', dir = 0, hover = null, down = 0, last = null, cd = 0, tt = 0;

const total = () => Object.values(inv).reduce((a, b) => a + b, 0);
function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; tt = 2.5; }
const spr = (k, d = 0, f = 0) => k === 'conveyor' ? SP.conv[d][f & 3] : k === 'seller' ? SP.seller[f === 1 ? 1 : 0] : k === 'erase' ? SP.erase : k === 'land' ? SP.land : k === 'upgrade' ? SP.upgrade : SP[k][d][f];

// ---- toolbar ----
const bar = $('hotbar');
TOOLS.forEach((k, i) => {
  const b = document.createElement('div'); b.className = 'slot'; b.dataset.k = k;
  const ic = document.createElement('canvas'); ic.width = ic.height = T;
  ic.getContext('2d').drawImage(spr(k, 0, k === 'conveyor' || k === 'seller' ? 0 : 4), 0, 0);
  const box = document.createElement('div'); box.className = 'ico'; box.append(ic);
  b.innerHTML = `<span class="k">${i + 1}</span>`; b.append(box);
  b.insertAdjacentHTML('beforeend', `<span class="n">${k === 'erase' ? 'Remove' : k === 'land' ? 'Land' : k === 'upgrade' ? 'Upgrade' : DEFS[k].n}</span><span class="c">${k === 'erase' ? '50% back' : k === 'land' ? '' : k === 'upgrade' ? 'faster' : '$' + DEFS[k].cost}</span>`);
  b.onclick = () => select(k); bar.append(b);
});
function select(k) { tool = k; $('tip').textContent = TIPS[k]; [...bar.children].forEach(b => b.classList.toggle('sel', b.dataset.k === k)); }
select('conveyor');

// ---- input (by physical key, cleared whenever focus is lost so keys never stick) ----
addEventListener('keydown', e => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) { if (e.code === 'Escape') e.target.blur(); return; }   // typing code
  held.add(e.code);
  if (e.code === 'KeyT' && !e.repeat) code.toggle();
  if (e.code.startsWith('Digit') && +e.code[5] >= 1 && +e.code[5] <= TOOLS.length) select(TOOLS[+e.code[5] - 1]);
  if (e.code === 'KeyR' && !e.repeat) dir = (dir + 1) % 4;
  if (e.code === 'Space') { e.preventDefault(); handMine(); }
  if (e.code === 'KeyE' && !e.repeat) handSell();
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => { held.clear(); down = 0; });
document.addEventListener('visibilitychange', () => held.clear());
document.addEventListener('focusin', () => held.clear());
const axis = (p, n) => (held.has(p[0]) || held.has(p[1]) ? 1 : 0) - (held.has(n[0]) || held.has(n[1]) ? 1 : 0);

const tileAt = e => ({ x: Math.floor((e.clientX * dpr / PS + cam.x) / T), y: Math.floor((e.clientY * dpr / PS + cam.y) / T) });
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
  if (tool === 'land') { if (first) { const e = world.buyLand(x, y); toast(e || 'Land purchased!'); } return; }
  if (tool === 'upgrade') { if (first) { const b = world.at(x, y), e = b ? world.upgrade(b) : 'Nothing to upgrade here'; toast(e || 'Upgraded!'); } return; }
  if (tool !== 'conveyor' && hitsPlayer(x, y)) { if (first) toast('Move out of the way first'); return; }
  if (tool === 'conveyor' && last && (last.x !== x || last.y !== y)) {   // dragging auto-routes belts
    const d = DX.findIndex((v, i) => v === x - last.x && DY[i] === y - last.y);
    if (d >= 0) { dir = d; const p = world.at(last.x, last.y); if (p && p.k === 'conveyor' && p.d !== d) { p.d = d; world.ver++; } }
  }
  const e = world.place(tool, x, y, dir);
  if (e && first) toast(e);
  last = { x, y };
}

// ---- hands (used by the keyboard AND by the player's C++ program) ----
function findOre() {
  const cx = pl.x / T, cy = (pl.y - 4) / T; let best = null, bd = 2;
  for (let y = Math.floor(cy) - 2; y <= Math.floor(cy) + 2; y++)
    for (let x = Math.floor(cx) - 2; x <= Math.floor(cx) + 2; x++) {
      const t = world.terr(x, y);
      if (t >= IRON && !world.at(x, y)) { const d = Math.hypot(x + .5 - cx, y + .5 - cy); if (d < bd) { bd = d; best = { t, x, y }; } }
    }
  return best;
}
function findSeller() {
  const cx = pl.x / T, cy = (pl.y - 4) / T; let near = null;
  for (let y = Math.floor(cy) - 3; y <= Math.floor(cy) + 3; y++)
    for (let x = Math.floor(cx) - 3; x <= Math.floor(cx) + 3; x++) {
      const b = world.at(x, y); if (b && b.k === 'seller' && Math.hypot(x + .5 - cx, y + .5 - cy) < 3.2) near = b;
    }
  return near;
}
function mineOnce() {
  const o = findOre(); if (!o || total() >= CAP) return false;
  const k = o.t === IRON ? 'iron_ore' : 'copper_ore'; inv[k] = (inv[k] || 0) + 1;
  for (let i = 0; i < 3; i++) world.fx(o.x * T + 8, o.y * T + 8, (Math.random() - .5) * 30, -20 - Math.random() * 10, 110, 1.6, o.t === IRON ? '#aab4c0' : '#d9783a', 1, 0);
  return true;
}
function sellAll(near) { for (const k in inv) { world.sell(k, inv[k], near); delete inv[k]; } }
function handMine() {
  if (cd > 0) return;
  if (!findOre()) return toast('Stand next to an ore deposit, then press Space');
  if (total() >= CAP) return toast('Hands full: sell at a Seller (E)');
  mineOnce(); cd = .3;
}
function handSell() {
  const near = findSeller();
  if (!near) return toast('Stand next to a Seller to sell what you carry');
  if (!total()) return toast('You are not carrying anything');
  sellAll(near);
}

// ---- bridge to the player's C++ program ----
const MTYPE = { miner: 0, furnace: 1, assembler: 2, seller: 3 };
const bufOf = o => o.k === 'furnace' ? o.inb.length + o.out.length : o.k === 'assembler' ? Object.values(o.inv).reduce((a, b) => a + b, 0) + o.out.length : o.out.length;
const bridge = {
  snapshot() {                                              // what the program is allowed to see, frozen at the start of a tick
    const refs = world.list.filter(o => o.k !== 'conveyor'), ore = findOre();
    return { refs, data: {
      money: Math.floor(world.money), cap: CAP, inv: [inv.iron_ore || 0, inv.copper_ore || 0],
      nearOre: ore ? 1 : 0, oreKind: ore && ore.t === IRON ? 0 : 1, nearSeller: findSeller() ? 1 : 0,
      prices: [world.price('iron_ore'), world.price('copper_ore')], secs: Math.floor(world.time),
      machines: refs.map(o => ({ t: MTYPE[o.k], s: o.on ? 1 : 0, lv: o.lv, buf: bufOf(o), uc: world.upgradeCost(o), base: DEFS[o.k].cost })),
    } };
  },
  apply(cmds, refs) {                                       // the game re-checks everything: the program only asks
    for (const c of cmds) {
      if (c.c === 'mine') mineOnce();
      else if (c.c === 'sell') { const s = findSeller(); if (s && total()) sellAll(s); }
      else if (c.c === 'up') { const o = refs[c.id]; if (o && world.list.includes(o)) world.upgrade(o); }
    }
  },
};
const code = initCode(bridge);

// ---- pixel digits for "+$14" pop-ups ----
const GL = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111',
  $: '011110010011110', '+': '000010111010000' };
function glyphs(s, x, y, col, sc = 1) {
  ctx.fillStyle = col;
  for (const ch of s) { const g = GL[ch]; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + i % 3 * sc, y + (i / 3 | 0) * sc, sc, sc); x += 4 * sc; }
}
// locked land: dimmed, fenced with hazard tape, price in the middle
function drawLocked() {
  const lc = world.landCost(); if (!lc) return;
  for (let py = 0; py < PROWS; py++) for (let qx = 0; qx < PCOLS; qx++) {
    if (world.owned[py][qx]) continue;
    const X = qx * PW * T - cam.x, Y = py * PH * T - cam.y, w = PW * T, h = PH * T;
    if (X > vw || Y > vh || X + w < 0 || Y + h < 0) continue;
    ctx.fillStyle = 'rgba(8,12,18,.42)'; ctx.fillRect(X, Y, w, h);
    for (let i = 0; i < w; i += 8) for (const [oy, c] of [[0, 4], [h - 2, 4]]) { ctx.fillStyle = '#f2c230'; ctx.fillRect(X + i, Y + oy, c, 2); ctx.fillStyle = '#201a15'; ctx.fillRect(X + i + 4, Y + oy, 4, 2); }
    for (let i = 0; i < h; i += 8) for (const ox of [0, w - 2]) { ctx.fillStyle = '#f2c230'; ctx.fillRect(X + ox, Y + i, 2, 4); ctx.fillStyle = '#201a15'; ctx.fillRect(X + ox, Y + i + 4, 2, 4); }
    const s = '$' + lc, tw = s.length * 8 - 2, tx = X + (w - tw) / 2, ty = Y + h / 2 - 5;
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) glyphs(s, tx + ox, ty + oy, '#201a15', 2);
    glyphs(s, tx, ty, '#f2c230', 2);
  }
}

// ---- render ----
const beltSprite = (b, cf) => { const s = world.shape(b); return s.t === 0 ? SP.conv[b.d][cf] : s.t === 1 ? SP.cornerR[s.f][cf] : SP.cornerL[s.f][cf]; };
function render() {
  const ct = world.time, px = snap(pl.x), py = snap(pl.y);
  const hx = Math.round(vw * PS / 2) / PS, hy = Math.round(vh * PS / 2) / PS;     // constant: no round-off wobble
  cam.x = vw >= W * T ? snap((W * T - vw) / 2) : Math.max(0, Math.min(snap(W * T - vw), px - hx));
  cam.y = vh >= H * T ? snap((H * T - vh) / 2) : Math.max(0, Math.min(snap(H * T - vh), py - hy));
  ctx.fillStyle = '#2c6296'; ctx.fillRect(0, 0, vw, vh);
  ctx.drawImage(TERR[Math.floor(ct * 2) & 3], -cam.x, -cam.y);
  drawLocked();

  const x0 = Math.max(0, Math.floor(cam.x / T)), x1 = Math.min(W - 1, Math.floor((cam.x + vw) / T));
  const y0 = Math.max(0, Math.floor(cam.y / T)), y1 = Math.min(H - 1, Math.floor((cam.y + vh) / T));
  const cf = Math.floor(ct * 6) & 3;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = world.b[y * W + x];
    if (b && b.k === 'conveyor') ctx.drawImage(beltSprite(b, cf), x * T - cam.x, y * T - cam.y);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = world.b[y * W + x];
    if (b && b.k === 'conveyor' && b.it) {
      let ox, oy;
      if (b.p < .5) { ox = -DX[b.f] * (.5 - b.p) * T; oy = -DY[b.f] * (.5 - b.p) * T; }
      else { ox = DX[b.d] * (b.p - .5) * T; oy = DY[b.d] * (b.p - .5) * T; }
      ctx.drawImage(SP.item[b.it], snap(x * T + 5.5 + ox) - cam.x, snap(y * T + 5.5 + oy) - cam.y);
    }
  }
  const prow = Math.max(y0, Math.min(y1, Math.floor((py - .01) / T)));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const m = world.b[y * W + x]; if (!m || m.k === 'conveyor') continue;
      const f = m.k === 'seller' ? (m.flash > 0 ? 1 : 0) : m.on ? Math.floor(ct * (m.k === 'miner' ? 8 : 8)) & 3 : 4;
      const mx = x * T - cam.x, my = y * T - cam.y;
      ctx.drawImage(spr(m.k, m.d, f), mx, my);
      ctx.fillStyle = '#ffe27a'; for (let i = 1; i < m.lv; i++) ctx.fillRect(mx + 3 + (i - 1) * 3, my + 14, 2, 2);   // level pips
      if (m.k === 'miner' && m.out.length) ctx.drawImage(SP.item[m.out[0]], mx + 5.5 + DX[m.d] * 5.5 - (DX[m.d] ? 0 : 0), my + 5.5 + DY[m.d] * 5.5);
    }
    if (y === prow) {
      const spriteSet = SP.bot[pl.face];
      const img = pl.moving ? spriteSet.walk[Math.floor(pl.dist / STRIDE) & 3] : spriteSet.idle[ct % 3.2 < .14 ? 1 : 0];
      ctx.drawImage(img, px - 8 - cam.x, py - 14 - cam.y);
    }
  }
  for (const p of world.parts) {
    ctx.globalAlpha = Math.min(1, p.a * 1.4) * (p.gr ? .7 : 1); ctx.fillStyle = p.c;
    const s = p.s0 + Math.floor((1 - p.a) * p.gr);
    ctx.fillRect(snap(p.x) - cam.x, snap(p.y) - cam.y, s, s);
  }
  ctx.globalAlpha = 1;
  for (const p of world.pops) {
    const s = '+$' + p.v, w = s.length * 4 - 1, x = snap(p.x - w / 2) - cam.x, y = snap(p.y - 8 - p.age * 12) - cam.y;
    ctx.globalAlpha = Math.min(1, (1 - p.age) * 2.2);
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) glyphs(s, x + ox, y + oy, '#201a15');
    glyphs(s, x, y, '#f2c230');
  }
  ctx.globalAlpha = 1;
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < W && hover.y < H) {
    const hx2 = hover.x * T - cam.x, hy2 = hover.y * T - cam.y;
    ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1;
    if (tool === 'land') ctx.strokeRect(Math.floor(hover.x / PW) * PW * T - cam.x + .5, Math.floor(hover.y / PH) * PH * T - cam.y + .5, PW * T - 1, PH * T - 1);
    else {
      ctx.globalAlpha = .6; ctx.drawImage(spr(tool, dir, tool === 'conveyor' ? cf : 4), hx2, hy2); ctx.globalAlpha = 1;
      if (tool !== 'erase' && world.err(tool, hover.x, hover.y)) { ctx.fillStyle = 'rgba(220,40,30,.4)'; ctx.fillRect(hx2, hy2, T, T); }
      ctx.strokeRect(hx2 + .5, hy2 + .5, T - 1, T - 1);
    }
  }
}

// ---- HUD (only touches the DOM when text actually changes) ----
const cache = {};
const setHTML = (id, html) => { if (cache[id] !== html) { cache[id] = html; $(id).innerHTML = html; } };
const landEl = bar.querySelector('[data-k="land"] .c');
function hud() {
  setHTML('money', '$' + Math.floor(world.money));
  const lines = Object.entries(inv).map(([k, n]) => `${ITEMS[k].n} x${n}`);
  setHTML('inv', `Carrying ${total()}/${CAP}` + (lines.length ? '<br>' + lines.join('<br>') : '') +
    `<br>Reach: ore ${findOre() ? 'yes' : 'no'}, Seller ${findSeller() ? 'yes' : 'no'}`);
  setHTML('stats', `Items sold: ${world.stats.sold}<br>Earned: $${world.stats.earned}<br>Income: $${world.income()}/min`);
  setHTML('market', 'Market<br>' + Object.keys(ITEMS).map(k => { const pct = Math.round((1 - world.mult[k]) * 100); return `${ITEMS[k].n} $${world.price(k)}` + (pct >= 5 ? ` <span class="dn">-${pct}%</span>` : ''); }).join('<br>'));
  const lc = world.landCost(), lt = lc ? '$' + lc : 'All owned'; if (landEl.textContent !== lt) landEl.textContent = lt;
  setHTML('dir', tool === 'erase' ? '' : 'Facing ' + '→↓←↑'[dir] + ' (R rotates)');
}

// ---- loop: dt-based, so speed is identical at 30, 60 or 144 fps ----
let prev = 0;
function frame(now) {
  const dt = prev ? Math.min(.05, (now - prev) / 1000) : 0; prev = now;
  pl.update(world, dt, axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']));
  cd -= dt; world.step(dt); code.update(dt); render(); hud();
  if (tt > 0 && (tt -= dt) <= 0) $('toast').style.display = 'none';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
