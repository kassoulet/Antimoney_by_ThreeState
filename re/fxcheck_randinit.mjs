// node re/fxcheck_randinit.mjs randinit.json (python3 -I re/oracle_randinit.py randinit.json, from snap12.pkl): the init chain of rand() calls
// (compose.js initChain: synth precalc count, then slots 4, 11, 12, 14, 15, 16, 24 in slot order) vs the original's memory after init.
import fs from 'fs'; import { initChain } from '../web/fx/compose.js'; import { setExeData, bytes } from '../web/fx/exedata.js'; import { loadMeshes, MESH_STREAM } from '../web/fx/slot11.js';
const J = JSON.parse(fs.readFileSync(process.argv[2])), H = h => Buffer.from(h, 'hex');
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const C = initChain(loadMeshes(bytes(...MESH_STREAM)));
const diff = (a, b) => { let d = Math.abs(a.length - b.length); for (let i = 0; i < Math.min(a.length, b.length); i++) d += a[i] !== b[i]; return d; };
let fail = 0; const rep = (name, d, n) => { console.log(`${name}: ${d} of ${n} differ`); fail ||= d; };
rep('rand state after init', (C.state >>> 0) !== J.seed ? 1 : 0, 1);
{ const R = H(J.slot4), P = C.part; let d = 0; for (let i = 0; i < 1024; i++) for (let k = 0; k < 5; k++) d += P[5 * i + k] !== R.readInt32LE(24 * i + 4 * k); rep('slot 4 particle fields (x,y,z,vx,vy)', d, 5120); }
rep('slot 15 map bytes', diff(C.map15, H(J.slot15)), 65536);
rep('slot 16 srand seeds', diff(C.seeds16, J.slot16), 64);
{ const W = C.s12.walk, R = H(J.slot12walk); let d = 0; W.forEach((w, i) => { for (let k = 0; k < 3; k++) d += w.cur[k] !== R.readInt32LE(0x28 * i + 4 + 4 * k); }); rep('slot 12 walker cells', d, 48); }
{ const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer); let d = 0; C.s14.W.forEach((w, i) => { f32[0] = w.per; const r = J.slot14[i]; d += (u32[0] !== r[0]) + (w.cur !== r[1]) + (w.prev !== r[2]); }); rep('slot 14 walker fields (period, cur, prev)', d, 900); }
rep('slot 24 grain texture bytes (text blank)', diff(C.grain, H(J.slot24)), 0x60000);
process.exit(fail ? 1 : 0);
