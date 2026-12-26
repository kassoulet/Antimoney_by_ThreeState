// node re/fxcheck_grain.mjs [N...] : slot 24 grain vs the golden frames re/fbv (frame N at clock 800+40*(N-20) ms, music frozen at order 0, so slots 3, 16, 24 run;
// GDI text blank, so slot 16 draws nothing but still draws its rand()). Per frame the original does srand(seed16[k]) + 8192 rand() in slot 16, then
// slot 24 takes off = rand() % 0x30000 and adds the init texture at off. The residual (golden - slot 3) must equal texture[off + i] for one k:
// reports, per frame, the k that matches all 196608 pixels (or the fewest mismatches) and the k predicted by slot 16's index ftol(dt*0.01333) & 63.
import fs from 'fs'; import { frame } from '../web/fx/fx03.js'; import { initChain } from '../web/fx/compose.js'; import { Rand } from '../web/fx/rand.js';
import { setExeData, bytes } from '../web/fx/exedata.js'; import { loadMeshes, MESH_STREAM } from '../web/fx/slot11.js'; import { seedIndex } from '../web/fx/slot16.js';
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const C = initChain(loadMeshes(bytes(...MESH_STREAM)), null), T = C.grain;
const OFF = C.seeds16.map(sd => { const R = new Rand(sd); R.skip(8192); return R.rand() % 0x30000; });
const list = process.argv.length > 2 ? process.argv.slice(2).map(Number) : Array.from({ length: 606 }, (_, i) => 20 + i);
const out = new Uint8Array(512 * 384); let exact = 0, tot = 0; const ks = [];
for (const n of list) {
  const g = fs.readFileSync(new URL(`./fbv/fb${n}.bin`, import.meta.url)).subarray(1024), ms = 800 + 40 * (n - 20); frame(ms - 40, out);
  let best = -1, bm = 1e9;
  for (let k = 0; k < 64; k++) { const o = OFF[k]; let m = 0; for (let i = 0; i < out.length && m < bm; i++) if (((g[i] - out[i]) & 255) !== T[o + i]) m++; if (m < bm) { bm = m; best = k; } }
  tot++; if (!bm) exact++; ks.push([n, ms, best, bm]);
}
// which t0 explains the matched k sequence? (slot 16 dt = ms - t0)
let bt = null, bc = -1;
for (let t0 = -2000; t0 <= 2000; t0 += 1) { let c = 0; for (const [, ms, k] of ks) c += seedIndex(ms - t0) === k; if (c > bc) { bc = c; bt = t0; } }
for (const [n, ms, k, m] of ks.filter((_, i) => i < 5 || i % 100 === 0)) console.log(`fb${n} ms ${ms}: k ${k}, ${m} pixels differ, predicted k ${seedIndex(ms - bt)}`);
console.log(`${exact} of ${tot} frames: grain exact (0 of 196608 pixels differ) for some k; best slot 16 t0 = ${bt} ms explains ${bc} of ${tot} k's`);
