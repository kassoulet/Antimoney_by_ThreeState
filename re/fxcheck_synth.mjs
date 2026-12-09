// node re/fxcheck_synth.mjs K synK.bin (~/venv/bin/python re/oracle_synth.py K synK.bin): instrument K of the precalc (0..11 in the order of
// web/audio/bank.js's synth calls, rand() from state 1 through the earlier ones) stage by stage: oscillator sum, filter, final bytes.
import fs from 'fs'; import { setExeData, bytes } from '../web/fx/exedata.js'; import { parseSynth, renderSynth } from '../web/audio/bank.js'; import { Rand } from '../web/fx/rand.js';
{ const b = fs.readFileSync(new URL('../web/assets/exedata.bin', import.meta.url)); setExeData(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
const BL = [[0x426a68, 0x44], [0x426aac, 0xb6], [0x426b62, 0xb6], [0x426c18, 0x94], [0x426cac, 0x94], [0x426d40, 0x7c], [0x426dbc, 0x7c], [0x426e38, 0x7c], [0x426eb4, 0x7c], [0x426f30, 0x74], [0x426fa4, 0x84], [0x427028, 0x3c]];
const K = +process.argv[2], ref = fs.readFileSync(process.argv[3]), n = ref.readUInt32LE(0);
const rA = new Int32Array(ref.buffer.slice(ref.byteOffset + 4, ref.byteOffset + 4 + 4 * n)), rB = new Int32Array(ref.buffer.slice(ref.byteOffset + 4 + 4 * n, ref.byteOffset + 4 + 8 * n)), rO = new Int8Array(ref.buffer.slice(ref.byteOffset + 4 + 8 * n));
const G = new Rand(1); let probe, out;
for (let k = 0; k <= K; k++) { probe = {}; out = renderSynth(parseSynth(bytes(...BL[k])), G.rand, probe); }
const cmp = (name, a, b) => { let d = 0, first = -1, mx = 0; for (let i = 0; i < n; i++) if (a[i] !== b[i]) { d++; if (first < 0) first = i; mx = Math.max(mx, Math.abs(a[i] - b[i])); } console.log(`${name}: ${d} of ${n} differ${d ? `, first at ${first} (port ${a[first]}, emulator ${b[first]}), max |diff| ${mx}` : ''}`); return d; };
let tot = cmp('oscillators', probe.osc, rA) + cmp('filter', probe.filter, rB) + cmp('output', out, rO);
process.exit(tot ? 1 : 0);
