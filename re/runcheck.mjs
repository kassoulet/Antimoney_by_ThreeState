// Whole-demo check of web/fx/compose.js against the original's main loop on the same picture clock (re/oracle_run.py).
//   node re/runcheck.mjs inputs DIR                 writes DIR/rows.json and DIR/masks.bin (synthetic text masks, used by both sides)
//   node re/runcheck.mjs RATE run.bin DIR [first last]   compares every picture: screen (crc32 of 196608 bytes), palette level, rand() state
// env OWN=1: the original's per-picture motion (nothing held), the setting to compare with; without it the player's.   DUMP=n1,n2 writes DIR/pN.bin
import fs from 'fs'; import zlib from 'zlib';
import * as C from '../web/fx/compose.js'; import { build } from '../web/fx/fx13.js'; import { setExeData, bytes } from '../web/fx/exedata.js'; import { loadMeshes, MESH_STREAM } from '../web/fx/slot11.js';
import { renderSong } from '../web/audio/music.js'; import { Rand } from '../web/fx/rand.js';
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const [, , cmd, a1, a2, first, last] = process.argv;
if (cmd === 'inputs') {
  fs.mkdirSync(a1, { recursive: true }); fs.writeFileSync(a1 + '/rows.json', JSON.stringify(renderSong(new Rand(1).rand, 179.5).rows));
  const R = new Rand(7), P = [], gen = (w, h, v, k) => P.push(Uint8Array.from({ length: w * h }, (_, i) => { const x = i % w, y = i / w | 0; return ((x / (5 + k) | 0) + (y / 7 | 0)) & 1 && R.rand() % 11 > 3 ? v : 0; }));
  gen(256, 256, 0xff, 4); gen(3584, 200, 0x65, 6); gen(128, 32, 0xff, 1); for (let k = 0; k < 3; k++) gen(512, 160, 0xc8, 8 + k); for (let k = 0; k < 5; k++) gen(1536, 16, 0x65, k); gen(512, 384, 0x65, 9);
  fs.writeFileSync(a1 + '/masks.bin', Buffer.concat(P)); console.log('wrote', a1 + '/rows.json', a1 + '/masks.bin'); process.exit();
}
const M = fs.readFileSync(a2 + '/masks.bin'), B = fs.readFileSync(a1); let o = 0; const take = n => new Uint8Array(M.subarray(o, o += n));
build(); C.setSlot11(loadMeshes(bytes(...MESH_STREAM)));
C.setMask(take(65536)); { const m = take(716800); C.setText3([m, m]); } C.setMask16(take(4096)); C.setStrips([0, 1, 2].map(() => take(0x14000))); C.setStrips23([0, 1, 2, 3, 4].map(() => take(0x6000))); C.setOverlay14(take(0x30000));
C.setRate(+cmd, !process.env.OWN); C.setRows(JSON.parse(fs.readFileSync(a2 + '/rows.json')));
const out = new Uint8Array(512 * 384), N = Math.min(B.length / 16, last === undefined ? 1e9 : +last + 1), dump = new Set((process.env.DUMP || '').split(',').filter(Boolean).map(Number));
const by = new Map(); let px = 0, lv = 0, rs = 0, tot = 0, t = 0, runs = [];
for (let n = +first || 0; n < N; n++) {
  const ms = C.tick(n), ax = C.positionAt(ms), t0 = performance.now(), lvl = C.render(ax, ms, out, true); t += performance.now() - t0;
  const bp = zlib.crc32(out) !== B.readUInt32LE(16 * n), bl = lvl !== B.readUInt32LE(16 * n + 4), br = (C.randAfter(n) >>> 0) !== B.readUInt32LE(16 * n + 8);
  if (dump.has(n)) fs.writeFileSync(`${a2}/p${n}.bin`, out);
  const key = [...C.state(ax, ms).on].sort((a, b) => a - b).join(','), e = by.get(key) || { n: 0, px: 0, lv: 0, rs: 0, from: n }; by.set(key, e); e.n++; e.to = n; e.px += bp; e.lv += bl; e.rs += br;
  tot++; px += bp; lv += bl; rs += br;
  if (bp || bl) { const l = runs[runs.length - 1]; if (l && l[1] === n - 1) l[1] = n; else runs.push([n, n]); }
}
for (const [k, e] of by) console.log(`slots ${k}: pictures ${e.from}-${e.to} (${e.n}), differing: screen ${e.px}, level ${e.lv}, rand state ${e.rs}`);
console.log('differing stretches:', runs.slice(0, 30).map(([a, b]) => a === b ? a : a + '-' + b).join(' ') || 'none', runs.length > 30 ? `... (${runs.length})` : '');
console.log(`${tot} pictures at ${cmd}/s: ${tot - px} screens, ${tot - lv} levels and ${tot - rs} rand() states equal the original's; ${(t / tot).toFixed(1)} ms per picture`);
process.exit(px || lv || rs ? 1 : 0);
