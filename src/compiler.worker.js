// Runs a REAL Clang/LLD (compiled to WebAssembly) and turns the player's C++ into a .wasm module.
// The compiler is ~100 MB, so it is downloaded lazily (only when the player presses RUN) and cached by the browser.
const VERSION = '22.0.0-git20695-13';
const SOURCES = [
  new URL('../vendor/yowasp-clang/', import.meta.url).href,        // optional self-hosted copy (see README)
  `https://cdn.jsdelivr.net/npm/@yowasp/clang@${VERSION}/`,
  `https://unpkg.com/@yowasp/clang@${VERSION}/`,
];

// Added to every program automatically. These are the ONLY things player code can call.
const HEADER = `#pragma once
enum Item { IRON_ORE = 0, COPPER_ORE = 1 };
enum MachineType { MINER = 0, FURNACE = 1, ASSEMBLER = 2, SELLER = 3 };
#define GAME_FN(name) __attribute__((import_module("env"), import_name(#name)))
extern "C" {
GAME_FN(g_money)     int  getMoney();
GAME_FN(g_inventory) int  getInventory(Item item);
GAME_FN(g_mine)      bool mine();
GAME_FN(g_sell)      int  sell();
GAME_FN(g_count)     int  machineCount();
GAME_FN(g_type)      int  machineType(int id);
GAME_FN(g_status)    int  machineStatus(int id);
GAME_FN(g_level)     int  machineLevel(int id);
GAME_FN(g_buffer)    int  machineBuffer(int id);
GAME_FN(g_upcost)    int  upgradeCost(int id);
GAME_FN(g_upgrade)   bool upgradeMachine(int id);
GAME_FN(g_time)      int  gameSeconds();
GAME_FN(g_print)     void g_print(int value);
GAME_FN(g_prints)    void g_prints(const char* text);
}
inline void print(int value) { g_print(value); }
inline void print(const char* text) { g_prints(text); }
void tick();
`;
const EPILOGUE = `extern "C" void __wasm_call_ctors();
extern "C" __attribute__((export_name("game_tick"))) void game_tick() {
  static bool booted = false;
  if (!booted) { booted = true; __wasm_call_ctors(); }
  tick();
}
`;
const FLAGS = ['clang++', '-O1', '-std=c++17', '-fno-exceptions', '-fdiagnostics-color=never',
  '-Wl,--no-entry', '-Wl,--max-memory=33554432', '-Wl,-z,stack-size=131072', '-Wl,--strip-all'];

const post = m => postMessage(m);
const mods = {};
const dec = new TextDecoder();

async function compile(src) {
  const files = { 'factory.h': HEADER, 'main.cpp': '#include "factory.h"\n#line 1 "your_code.cpp"\n' + src + '\n#line 1 "game_runtime.cpp"\n' + EPILOGUE };
  let lastErr = null;
  for (const base of SOURCES) {
    let err = '';
    try {
      mods[base] ||= await import(base + 'gen/bundle.js');
      const out = await mods[base].runClang([...FLAGS, 'main.cpp', '-o', 'a.wasm'], files, {
        stderr: b => { if (b) err += typeof b === 'string' ? b : dec.decode(b); },
        fetchProgress: e => post({ type: 'progress', pct: Math.round(100 * e.doneLength / Math.max(1, e.totalLength)) }),
      });
      return { ok: true, wasm: out['a.wasm'].slice() };
    } catch (e) {
      if (err || e.code) {                                      // the compiler ran and rejected the program
        let msg = err.split('\n').filter(l => !l.startsWith('wasm-ld: warning')).slice(0, 40).join('\n').trim();
        if (/undefined symbol: tick\(\)/.test(msg)) msg += '\n\nYour program must define:  void tick() { ... }';
        return { ok: false, errors: msg || String(e.message || e) };
      }
      lastErr = e; delete mods[base];                           // could not download from this source: try the next
    }
  }
  return { ok: false, fatal: true, errors: 'Could not download the C++ compiler (' + lastErr + ').\nCheck your connection, or self-host it (see README).' };
}

onmessage = async ({ data }) => {
  if (data.type !== 'compile') return;
  const r = await compile(data.src);
  post({ type: 'result', id: data.id, ...r }, r.wasm ? [r.wasm.buffer] : []);
};
