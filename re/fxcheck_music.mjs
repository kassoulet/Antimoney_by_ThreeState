// node re/fxcheck_music.mjs ref.raw [seconds] (ref: ~/venv/bin/python re/oracle_music.py SECONDS ref.raw, the original player under Unicorn):
// web/audio/bank.js + web/audio/mxm.js from scratch vs the original's s16 stereo output, sample by sample; prints the first differing frame,
// the count of differing samples, max |diff| and the render speed.
import fs from 'fs'; import { setExeData } from '../web/fx/exedata.js'; import { buildBank } from '../web/audio/bank.js'; import { MxmPlayer, toS16, RATE } from '../web/audio/mxm.js'; import { Rand } from '../web/fx/rand.js'; import { renderSong } from '../web/audio/music.js';
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const r = fs.readFileSync(process.argv[2]), ref = new Int16Array(r.buffer.slice(r.byteOffset, r.byteOffset + r.length));
const frames = Math.min(ref.length >> 1, process.argv[3] ? Math.round(+process.argv[3] * RATE) : Infinity);
const { bank } = buildBank(new Rand(1).rand), P = new MxmPlayer(bank); P.play(0);
const mix = new Int32Array(2 * frames), out = new Int16Array(2 * frames), t = performance.now();
for (let k = 1, done = 0; done < frames; k++) { const n = Math.min(Math.trunc(k * 25 * RATE / 1000) - done, frames - done); P.render(mix, done, n); done += n; }
const ms = performance.now() - t; toS16(mix, out);
let d = 0, mx = 0, first = -1; for (let i = 0; i < 2 * frames; i++) if (out[i] !== ref[i]) { d++; mx = Math.max(mx, Math.abs(out[i] - ref[i])); if (first < 0) first = i; }
console.log(`${frames} frames (${(frames / RATE).toFixed(1)} s): ${d} of ${2 * frames} samples differ${d ? `, first at frame ${first >> 1} (${(first / 2 / RATE).toFixed(3)} s; port ${out[first]}, original ${ref[first]}), max |diff| ${mx}` : ''}; render ${ms.toFixed(0)} ms (${(frames / RATE * 1000 / ms).toFixed(0)}x real time)`);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, out);
// the player's version (web/audio/music.js: thread-sized pieces, lead-in, float output) and its row table vs re/rows.json (from pos.json of the 330 s emulator run)
const S = renderSong(new Rand(1).rand, 179.5); let d2 = 0;
for (let i = 0; i < Math.min(frames, S.left.length - S.lead); i++) { if (Math.round(S.left[S.lead + i] * 32768) !== ref[2 * i]) d2++; if (Math.round(S.right[S.lead + i] * 32768) !== ref[2 * i + 1]) d2++; }
let d3 = 0; const R = JSON.parse(fs.readFileSync(new URL('rows.json', import.meta.url))); R.forEach((v, i) => d3 += v !== S.rows[i]);
console.log(`music.js (lead-in ${S.lead} frames, ${S.left.length} frames): ${d2} samples differ from the reference after the lead-in; row table: ${d3} of ${R.length} rows differ from re/rows.json`);
process.exit(d || d2 || d3 ? 1 : 0);
