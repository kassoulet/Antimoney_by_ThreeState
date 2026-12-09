// node re/fxcheck_exedata.mjs : the data built in JS from the EXE's own bytes (web/assets/exedata.bin) vs the emulator memory dumps it replaced.
// slot 13 images (fx13.js build) vs re/fx13.raw (H7PTRDUMP=0x42739c,4,196608 from a live run, git-ignored: regenerate with emu.py if missing);
// slot 11 meshes (slot11.js loadMeshes) vs re/slot11.dump.bin (u32 nobj; per object u32 nv, u32 nf, nv*3 f32, nf*3 u16, dumped after init 0x403d70).
import fs from 'fs'; import { setExeData, bytes } from '../web/fx/exedata.js'; import { build } from '../web/fx/fx13.js'; import { loadMeshes, MESH_STREAM } from '../web/fx/slot11.js';
const rd = n => fs.readFileSync(new URL(n, import.meta.url));
{ const b = rd('../web/assets/exedata.bin'); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
let fail = 0;
const I = build();
if (fs.existsSync(new URL('fx13.raw', import.meta.url))) { const R = rd('fx13.raw'); let d = 0; for (let i = 0; i < R.length; i++) d += I[i] !== R[i]; console.log(`slot 13 images: ${d} of ${R.length} bytes differ`); fail ||= d || R.length !== I.length; }
else console.log('slot 13 images: re/fx13.raw missing, skipped');
const M = loadMeshes(bytes(...MESH_STREAM)), parts = [new Uint32Array([M.length])];
for (const m of M) parts.push(new Uint32Array([m.V.length, m.faces.length]), new Float32Array(m.V.flat()), new Uint16Array(m.faces.flatMap(f => f.i)));
const mine = Buffer.concat(parts.map(a => Buffer.from(a.buffer))), ref = rd('slot11.dump.bin'); let d = Math.abs(mine.length - ref.length);
for (let i = 0; i < Math.min(mine.length, ref.length); i++) d += mine[i] !== ref[i];
console.log(`slot 11 meshes: ${M.length} objects, ${d} of ${ref.length} bytes differ`); fail ||= d;
process.exit(fail ? 1 : 0);
