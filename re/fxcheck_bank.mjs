// node re/fxcheck_bank.mjs bank.bin (python3 -I re/oracle_bank.py bank.bin, from snap.pkl at CreateThread): the music bank built by web/audio/bank.js
// (module + 6 raw + 11 synthesised samples) vs the emulator's memory, per sample, and the rand() state after the precalc (noise oscillators).
import fs from 'fs'; import { setExeData } from '../web/fx/exedata.js'; import { buildBank } from '../web/audio/bank.js'; import { Rand } from '../web/fx/rand.js';
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const ref = fs.readFileSync(process.argv[2]), G = new Rand(1), t = performance.now(), { bank, spans, end } = buildBank(G.rand), ms = performance.now() - t;
let tot = 0;
const cmp = (a, n) => { let d = 0, mx = 0; for (let i = a; i < a + n; i++) { const x = (bank[i] << 24 >> 24) - (ref[i] << 24 >> 24); if (x) { d++; mx = Math.max(mx, Math.abs(x)); } } return [d, mx]; };
{ const [d] = cmp(0, 0x901d); console.log(`module: ${d} of ${0x901d} bytes differ`); tot += d; }
for (const s of spans) { const [d, mx] = cmp(s.at, s.len); tot += d; console.log(`${s.kind} 0x${s.addr.toString(16)} at 0x${s.at.toString(16)} len ${s.len}: ${d} differ${d ? ' (max |diff| ' + mx + ')' : ''}`); }
{ let d = 0; for (let i = end; i < bank.length; i++) d += bank[i] !== ref[i]; console.log(`after the samples: ${d} of ${bank.length - end} bytes differ`); tot += d; }
let n = 0, x = 1; while (x !== (G.s | 0) && n < 1e7) { x = (Math.imul(x, 214013) + 2531011) | 0; n++; }
console.log(`total ${tot} of ${bank.length} bytes differ; rand() calls by the precalc: ${n} (emulator: 187408); build ${ms.toFixed(0)} ms`);
process.exit(tot ? 1 : 0);
