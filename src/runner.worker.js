// Runs the player's compiled program inside a WebAssembly sandbox in a worker.
// It can only call the functions below, and it only ever sees a snapshot of the factory taken at the start of a tick.
let inst = null, mem = null, S = null, cmds = [], out = [], buf = '', hints = new Set();
const dec = new TextDecoder();
const push = c => { if (cmds.length < 64) cmds.push(c); };
const emit = t => { if (out.length < 30) out.push(t); };
const cstr = p => { const u = new Uint8Array(mem.buffer); let e = p; while (u[e] && e - p < 256) e++; return dec.decode(u.subarray(p, e)); };
const mach = i => S.machines[i];

const env = {
  g_money: () => S.money,
  g_inventory: i => S.inv[i] | 0,
  g_mine: () => {
    if (S.mined) return 0;
    if (!S.nearOre) { hints.add('mine(): no ore within reach. Stand next to an ore deposit.'); return 0; }
    if (S.invTotal >= S.cap) { hints.add('mine(): your hands are full (' + S.cap + ' items). Call sell() next to a Seller.'); return 0; }
    S.mined = 1; S.inv[S.oreKind]++; S.invTotal++; push({ c: 'mine' }); return 1;
  },
  g_sell: () => {
    if (!S.invTotal) return 0;
    if (!S.nearSeller) { hints.add('sell(): no Seller within 3 tiles of the robot (carrying ' + S.invTotal + ' items). Walk next to a Seller.'); return 0; }
    let g = 0; for (let k = 0; k < S.inv.length; k++) g += S.inv[k] * S.prices[k];
    S.money += g; S.inv.fill(0); S.invTotal = 0; push({ c: 'sell' }); return g;
  },
  g_count: () => S.machines.length,
  g_type: i => mach(i) ? mach(i).t : -1,
  g_status: i => mach(i) ? mach(i).s : 0,
  g_level: i => mach(i) ? mach(i).lv : 0,
  g_buffer: i => mach(i) ? mach(i).buf : 0,
  g_upcost: i => mach(i) ? mach(i).uc : -1,
  g_upgrade: i => {
    const m = mach(i); if (!m || m.uc < 0 || S.money < m.uc) return 0;
    S.money -= m.uc; m.lv++; m.uc = m.lv >= 3 ? -1 : m.base * m.lv; push({ c: 'up', id: i }); return 1;
  },
  g_time: () => S.secs,
  g_print: v => emit(String(v)),
  g_prints: p => emit(cstr(p)),
};
function fdWrite(fd, iovs, n, nw) {                       // std::cout / printf end up here
  const dv = new DataView(mem.buffer); let w = 0, s = '';
  for (let i = 0; i < n; i++) {
    const p = dv.getUint32(iovs + i * 8, true), l = dv.getUint32(iovs + i * 8 + 4, true);
    s += dec.decode(new Uint8Array(mem.buffer, p, l)); w += l;
  }
  dv.setUint32(nw, w, true);
  buf += s; let k;
  while ((k = buf.indexOf('\n')) >= 0) { emit(buf.slice(0, k)); buf = buf.slice(k + 1); }
  return 0;
}
const wasi = new Proxy({ fd_write: fdWrite, proc_exit: () => { throw new Error('the program called exit()'); } },
  { get: (t, k) => (k in t ? t[k] : () => 0) });

onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const module = await WebAssembly.compile(data.wasm);
      inst = await WebAssembly.instantiate(module, { env, wasi_snapshot_preview1: wasi });
      mem = inst.exports.memory;
      postMessage({ type: 'ready' });
    } else if (data.type === 'tick') {
      S = data.snap; S.inv = S.inv.slice(); S.mined = 0; S.invTotal = S.inv.reduce((a, b) => a + b, 0);
      cmds = []; out = []; hints = new Set();
      inst.exports.game_tick();
      if (buf) { emit(buf); buf = ''; }
      postMessage({ type: 'tick', cmds, out, hints: [...hints] });
    }
  } catch (e) {
    postMessage({ type: 'trap', msg: String(e && e.message || e), out });
  }
};
