// Terminal panel (editor + output) and the controller that compiles and runs the player's C++ program.
// The game talks to it through `bridge` (see main.js): snapshot() reads the factory, apply() performs the program's commands.
const KEY = 'foundry.program.v1';
const $ = id => document.getElementById(id);

const EXAMPLES = {
  'Auto miner': `// tick() is called 4 times per second. Put everything you want automated in it.
// Stand next to ore (and a Seller) and let the code do the clicking.
void tick() {
  mine();                                   // hand-mine the ore next to you
  int load = getInventory(IRON_ORE) + getInventory(COPPER_ORE);
  if (load >= 20) {
    sell();                                 // needs a Seller within 3 tiles of you; the terminal tells you if not
  }
}
`,
  'Auto upgrader': `// Spend spare cash on faster miners and furnaces.
int reserve = 100;                          // always keep this much money

void tick() {
  for (int id = 0; id < machineCount(); id++) {
    int type = machineType(id);
    if (type != MINER && type != FURNACE) continue;
    int cost = upgradeCost(id);             // -1 means "cannot upgrade"
    if (cost > 0 && getMoney() - cost >= reserve) {
      upgradeMachine(id);
      print("upgraded machine");
      print(id);
    }
  }
}
`,
  'Machine report (vector + cout)': `#include <vector>
#include <iostream>

struct Info { int id; int level; int waiting; };
std::vector<Info> miners;
int lastReport = 0;

void tick() {
  if (gameSeconds() - lastReport < 10) return;
  lastReport = gameSeconds();
  miners.clear();
  for (int id = 0; id < machineCount(); id++) {
    if (machineType(id) == MINER) miners.push_back({id, machineLevel(id), machineBuffer(id)});
  }
  std::cout << "miners: " << miners.size() << std::endl;
  for (const Info& m : miners)
    std::cout << "  #" << m.id << " level " << m.level << ", " << m.waiting << " waiting" << std::endl;
}
`,
};
const API_DOC = `FACTORY API (declared in factory.h, included for you)
  void tick()              YOU write this. The game calls it 4 times a second.
  bool mine()              hand-mine ore (needs ore within 2 tiles; once per tick)
  int  sell()              sell what you carry (needs a Seller within 3 tiles); returns $ earned
  int  getMoney()          int getInventory(IRON_ORE | COPPER_ORE)
  int  gameSeconds()       seconds since the game started
  int  machineCount()      int machineType(id)   MINER FURNACE ASSEMBLER SELLER
  int  machineStatus(id)   1 = working, 0 = idle or blocked
  int  machineLevel(id)    1..3          int machineBuffer(id)  items waiting inside
  int  upgradeCost(id)     -1 = cannot   bool upgradeMachine(id)
  print(int)  print("text")   std::cout and <vector>, <string>... also work
Machine ids are 0..machineCount()-1. Variables declared outside tick() keep their values between ticks.`;

// ---------- syntax highlighting ----------
const KW = new Set('if else for while do return break continue switch case default struct class enum const static auto new delete public private using namespace typedef sizeof true false nullptr constexpr inline'.split(' '));
const TY = new Set('void int bool char long short unsigned float double size_t string vector Item MachineType Info'.split(' '));
const API = new Set('tick mine sell getMoney getInventory machineCount machineType machineStatus machineLevel machineBuffer upgradeCost upgradeMachine gameSeconds print IRON_ORE COPPER_ORE MINER FURNACE ASSEMBLER SELLER'.split(' '));
const RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*")|(#[^\n]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function highlight(src) {
  let out = '', last = 0;
  src.replace(RE, (m, c, s, p, n, id, off) => {
    out += esc(src.slice(last, off)); last = off + m.length;
    const cls = c ? 'c' : s ? 's' : p ? 'p' : n ? 'n' : KW.has(id) ? 'k' : TY.has(id) ? 't' : API.has(id) ? 'a' : '';
    out += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m); return m;
  });
  return out + esc(src.slice(last)) + '\n';
}

export function initCode(bridge) {
  const ed = $('src'), hl = $('hl'), gut = $('gut'), outEl = $('out');
  let compiler = null, runner = null, cid = 0, waiting = null, compiling = false;
  let running = false, busy = false, acc = 0, tickN = 0, wd = 0, refs = [];
  const hintAt = {};                                        // so the same warning is shown at most every 10 s

  // ---- output pane ----
  const log = (text, cls = '') => {
    const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = text; outEl.append(d);
    while (outEl.childNodes.length > 200) outEl.firstChild.remove();
    outEl.scrollTop = outEl.scrollHeight;
  };
  const setStatus = t => { $('cstat').textContent = t; };

  // ---- editor ----
  const sync = () => {
    hl.innerHTML = highlight(ed.value);
    gut.textContent = Array.from({ length: ed.value.split('\n').length }, (_, i) => i + 1).join('\n');
  };
  const save = () => { try { localStorage.setItem(KEY, ed.value); } catch (e) { /* storage may be blocked */ } };
  const insert = t => { if (!document.execCommand('insertText', false, t)) ed.setRangeText(t, ed.selectionStart, ed.selectionEnd, 'end'); };
  let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
  ed.value = saved || EXAMPLES['Auto miner']; sync();
  ed.addEventListener('input', () => { sync(); save(); });
  ed.addEventListener('scroll', () => { hl.scrollTop = ed.scrollTop; hl.scrollLeft = ed.scrollLeft; gut.scrollTop = ed.scrollTop; });
  ed.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); insert('  '); }
    else if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); run(); }
    else if (e.key === 'Enter') {                                   // keep indentation, indent after '{'
      const v = ed.value, s = ed.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1;
      e.preventDefault(); insert('\n' + /^ */.exec(v.slice(ls, s))[0] + (v[s - 1] === '{' ? '  ' : ''));
    }
  });
  const sel = $('examples');
  sel.innerHTML = '<option value="">Load example...</option>' + Object.keys(EXAMPLES).map(k => `<option>${k}</option>`).join('');
  sel.onchange = () => { if (EXAMPLES[sel.value]) { ed.value = EXAMPLES[sel.value]; sync(); save(); } sel.value = ''; };

  // ---- compile ----
  function getCompiler() {
    if (compiler) return compiler;
    compiler = new Worker(new URL('./compiler.worker.js', import.meta.url), { type: 'module' });
    compiler.onmessage = ({ data }) => {
      if (data.type === 'progress') setStatus('downloading compiler ' + data.pct + '%  (first run only)');
      else if (data.type === 'result' && waiting && data.id === cid) { const w = waiting; waiting = null; w(data); }
    };
    compiler.onerror = e => { if (waiting) { const w = waiting; waiting = null; compiler = null; w({ ok: false, errors: 'Compiler crashed: ' + (e.message || 'could not start the worker') }); } };
    return compiler;
  }
  async function run() {
    if (compiling) return;
    stop(true);
    compiling = true; setStatus('compiling...'); log('--- compiling ---', 'dim');
    const t0 = performance.now(), id = ++cid;
    const res = await new Promise(resolve => { waiting = resolve; getCompiler().postMessage({ type: 'compile', id, src: ed.value }); });
    compiling = false;
    if (res.cancelled) return;
    if (!res.ok) { log(res.errors, 'err'); setStatus('compile failed'); return; }
    log(`compiled in ${((performance.now() - t0) / 1000).toFixed(1)}s (${(res.wasm.byteLength / 1024).toFixed(0)} KB of WebAssembly)`, 'ok');
    startRunner(res.wasm);
  }
  function startRunner(wasm) {
    runner = new Worker(new URL('./runner.worker.js', import.meta.url), { type: 'module' });
    runner.onmessage = ({ data }) => {
      if (data.type === 'ready') { running = true; busy = false; acc = 0; tickN = 0; log('program started: tick() runs 4 times per second', 'ok'); setStatus('running'); }
      else if (data.type === 'tick') onTick(data);
      else if (data.type === 'trap') { (data.out || []).forEach(l => log(l)); fail('Runtime error: ' + data.msg); }
    };
    runner.onerror = e => fail('Runner crashed: ' + (e.message || 'unknown error'));
    runner.postMessage({ type: 'load', wasm }, [wasm.buffer]);
  }
  function stop(quiet) {
    clearTimeout(wd); busy = false;
    if (runner) { runner.terminate(); runner = null; if (!quiet && running) log('program stopped', 'dim'); }
    running = false;
    if (compiling && compiler) { compiler.terminate(); compiler = null; compiling = false; if (waiting) { const w = waiting; waiting = null; w({ cancelled: true }); } log('compile cancelled', 'dim'); }
    if (!quiet) setStatus('stopped');
  }
  function fail(msg) { log(msg, 'err'); stop(true); setStatus('stopped (error)'); }

  // ---- ticking ----
  function onTick(m) {
    clearTimeout(wd); busy = false; tickN++;
    bridge.apply(m.cmds, refs); m.out.forEach(l => log(l));
    for (const h of m.hints || []) { const now = performance.now(); if (!hintAt[h] || now - hintAt[h] > 10000) { hintAt[h] = now; log(h, 'warn'); } }
    if (tickN % 4 === 0) setStatus('running - tick ' + tickN);
  }
  function update(dt) {
    if (!running || busy) return;
    acc += dt; if (acc < .25) return;
    acc = 0; busy = true;
    const s = bridge.snapshot(); refs = s.refs;
    runner.postMessage({ type: 'tick', snap: s.data });
    wd = setTimeout(() => fail('tick() ran for more than half a second, so the program was stopped.\nDo you have a loop that never ends? (while (true) ...)'), 500);
  }

  // ---- buttons / panel ----
  const toggle = () => { document.body.classList.toggle('term-open'); if (document.body.classList.contains('term-open')) setTimeout(() => ed.focus(), 0); else ed.blur(); };
  $('termBtn').onclick = toggle; $('termClose').onclick = toggle;
  $('runBtn').onclick = run; $('stopBtn').onclick = () => stop(false);
  $('apiBtn').onclick = () => log(API_DOC, 'ok');
  log('Real C++ (Clang compiled to WebAssembly) running in a sandbox. Press RUN or Ctrl+Enter. API button lists the functions.', 'dim');
  setStatus('idle');
  return { update, toggle };
}
