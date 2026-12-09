// The music's sample bank, built at load like the original's precalc 0x40d640 (it runs before the effects' inits, drawing a loading frame
// after every sample): the MXM module (0x901d bytes from 0x41b810) followed by 17 samples, written one after the other at the write pointer
// (starting at the module's header field +0x1c):
//  - 6 "raw" samples (0x40d47b): 8-bit PCM stored at half rate in the EXE, each byte written twice;
//  - 11 synthesised instruments (0x40d500 -> 0x40d105): 3 oscillators (saw / sine / square / noise) playing a note pattern, a volume decay per
//    row, a 4-pole resonant low-pass or high-pass filter whose cutoff/resonance follow a second pattern (0x40ce51, 0x40cf84, 0x40d03c), an
//    optional feedback echo, then the top byte of each 16-bit sample is kept.
// Float maths follow the reference emulator's x87 in single precision (Math.fround after every operation, see re/NOTES.md); pow/sin/tan are
// computed as correctly rounded doubles (libm.js) like the C library the reference run used.
import { bytes } from '../fx/exedata.js';
import { sin, tan, pow2, mul24, div24 } from './libm.js';
const f = Math.fround;
export const BANK_SIZE = 0x21e88e, MODULE = [0x41b810, 0x901d];
// the precalc's calls in order: [kind, address of the data, length] (0x40d65b..0x40d75f)
const CALLS = [['raw', 0x424870, 0x539], ['synth', 0x426a68, 0x44], ['raw', 0x424b0c, 0xfaf], ['raw', 0x4252e3, 0x1062], ['raw', 0x425b14, 0x1467], ['raw', 0x426547, 0xa42],
  ['synth', 0x426aac, 0xb6], ['synth', 0x426b62, 0xb6], ['synth', 0x426c18, 0x94], ['synth', 0x426cac, 0x94], ['synth', 0x426d40, 0x7c], ['synth', 0x426dbc, 0x7c],
  ['synth', 0x426e38, 0x7c], ['synth', 0x426eb4, 0x7c], ['synth', 0x426f30, 0x74], ['synth', 0x426fa4, 0x84], ['synth', 0x427028, 0x3c]];
const ROW = 0xac4;   // samples per pattern row (44100 / 16)

// 0x40cdee: tan table of the filter, 512 entries over [0, pi/2)
let TAN = null;
const tanTable = () => TAN ||= Float32Array.from({ length: 512 }, (_, j) => f(tan(mul24(j, 0.0030679615757712823))));
// 0x40cf4c: tan(pi * c) by linear interpolation in the table
function tanPi(c) {
  const T = tanTable(), x = f(c * 1024), i = Math.trunc(x);
  return f(f(f(T[i + 1] - T[i]) * f(x - i)) + T[i]);
}
// filter object (0x80 bytes): two cascaded 2-pole sections, state s1..s4, coefficients g, c1..c4 (0x40ce51 recomputes them every sample)
function filter() { return { s1: 0, s2: 0, s3: 0, s4: 0, g: 0, c1: 0, c2: 0, c3: 0, c4: 0, max: 32000 }; }
function setCutoff(F, cut, res) {
  const t2 = f(tanPi(cut) * 2), k = f(1 / t2), s = f(Math.sqrt(res)), q1 = div24(0.765367, s), k4 = f(k * 4);
  const a1 = f(1 / f(f(f(f(q1 * 2) + k4) * k) + 1)), m = f(2 - f(f(k * k) * 8));
  F.c1 = f(m * a1); F.c2 = f(1 - f(f(f(q1 * 4) * k) * a1));
  const q2 = div24(1.847759, s), a2 = f(1 / f(f(f(f(q2 + q2) + k4) * k) + 1));
  F.c3 = f(m * a2); F.c4 = f(1 - f(f(f(q2 * 4) * k) * a2));
  F.g = f(f(a1 * a2) * 1);
}
const clamp32000 = v => v > 32000 ? 32000 : v < -32000 ? -32000 : v;
// 0x40cf84 (low-pass) / 0x40d03c (high-pass = input - low-pass) for one sample
function lowpass(F, x) {
  const v = f(f(f(x * F.g) - f(F.c1 * F.s1)) - f(F.c2 * F.s2)), o1 = f(f(f(F.s1 * 2) + F.s2) + v); F.s2 = F.s1; F.s1 = v;
  const v2 = f(f(o1 - f(F.s3 * F.c3)) - f(F.s4 * F.c4)), o2 = f(f(f(F.s3 * 2) + F.s4) + v2); F.s4 = F.s3; F.s3 = v2;
  return o2;
}
function highpass(F, x) {
  const v = f(f(f(x * F.g) - f(F.c1 * F.s1)) - f(F.s2 * F.c2)), o1 = f(f(F.s2 * 1) + f(F.s1 * 2)) ; const out1 = f(o1 + v); F.s2 = F.s1; F.s1 = v;
  const v2 = f(f(out1 - f(F.s3 * F.c3)) - f(F.s4 * F.c4)), o2 = f(f(f(F.s4 * 1) + f(F.s3 * 2)) + v2); F.s4 = F.s3; F.s3 = v2;
  return f(x - o2);
}
// 0x40cdc5: frequency (Hz) of a note given in semitones from C-5 (523.25 Hz)
const freq = n => mul24(pow2(mul24(n, 0.08333333333333333)), 523.2511596679688);

// 0x40d500: parse a parameter block; 0x40d105: render it (rand = the C rand(), shared with the rest of the program)
export function parseSynth(L) {
  const dv = new DataView(L.buffer, L.byteOffset, L.byteLength);
  const P = { highpass: (L[4] & 1) === 1, delay: dv.getFloat32(5, true), feedback: dv.getFloat32(9, true), rows: dv.getUint32(13, true) };
  const n1 = dv.getUint32(17, true); P.notes = L.slice(21, 21 + 2 * n1);
  let o = 21 + 2 * n1; const n2 = dv.getUint32(o, true); P.cutoffs = L.slice(o + 4, o + 4 + 2 * n2); o += 4 + 2 * n2;
  P.waves = [L[o], L[o + 1], L[o + 2]]; o += 3;
  P.amp = [0, 1, 2].map(k => dv.getFloat32(o + 4 * k, true)); P.detune = [0, 1, 2].map(k => dv.getFloat32(o + 12 + 4 * k, true));
  return P;
}
export function renderSynth(P, rand, probe = null) {
  const total = P.rows * ROW, rowLen = Math.trunc(total / P.rows), nNotes = P.notes.length >> 1, nCut = P.cutoffs.length >> 1;
  const A = new Int32Array(total), B = new Int32Array(total), totalF = f(total);
  // the original recomputes the period (pow) and the sine (sin) for every sample; they only depend on the note and on the phase, so they are
  // memoised here (the double-double libm is slow)
  const periods = Array.from({ length: nNotes }, (_, idx) => P.detune.map(d => f(44096 / freq(f(((P.notes[2 * idx] << 24) >> 24) + d)))));
  const sines = new Map(), sine = ph => { let v = sines.get(ph); if (v === undefined) sines.set(ph, v = mul24(sin(mul24(f(ph + ph), Math.PI)), 32767)); return v; };
  // oscillators and per-row volume decay
  for (let i = 0; i < total; i++) {
    const idx = Math.trunc(i / rowLen) % nNotes, frac = i % rowLen, rowPos = f(frac / f(totalF / P.rows));
    const note = (P.notes[2 * idx] << 24) >> 24; let sum = 0;
    if (P.notes[2 * idx] !== 0x7f) {
      const t = f(i), pers = periods[idx];
      for (let k = 0; k < 3; k++) {
        const per = pers[k];
        const pos = Math.trunc(f(f(t / per) * per)), ph = f((pos % Math.trunc(per)) / per), amp = P.amp[k];
        switch (P.waves[k]) {
          case 1: sum = f(sum + f(f(f(ph * 65536) - 32767) * amp)); break;                       // saw
          case 2: sum = f(sum + f(sine(ph) * amp)); break;                                       // sine
          case 3: sum = f(sum + f((ph < 0.5 ? -32767 : 32767) * amp)); break;                    // square
          case 4: sum = f(sum + f((rand() * 2 - 0x7fff) * amp)); break;                          // noise
        }
      }
    }
    let e = f(1 - f(f(f(P.notes[2 * idx + 1] * f(0.003921568859368563)) * 4) * rowPos)); if (!(e >= 0)) e = 0;
    A[i] = Math.trunc(f(e * sum));
  }
  if (probe) probe.osc = A.slice();
  // resonant filter, cutoff/resonance per row of the second pattern
  const F = filter();
  for (let i = 0; i < total; i++) {
    const idx = Math.trunc(i / rowLen) % nCut;
    let cut = f(f(0.49) - f(f(P.cutoffs[2 * idx] * f(0.003921568859368563)) * f(0.49))); if (cut === 0) cut = f(0.009999999776482582);
    const res = f(f(f(P.cutoffs[2 * idx + 1] * f(0.003921568859368563)) * 100) + 1);
    setCutoff(F, cut, res);
    B[i] = clamp32000(Math.trunc(P.highpass ? highpass(F, A[i]) : lowpass(F, A[i])));
  }
  if (probe) probe.filter = B.slice();
  A.set(B);
  // feedback echo (in place)
  if (P.feedback !== 0) for (let i = 0; i < total; i++) {
    const j = Math.trunc(f(i - P.delay));
    if (j >= 0) A[i] = clamp32000(Math.trunc(f(f(A[j] * P.feedback) + A[i])));
  }
  return Int8Array.from(A, v => v >> 8);
}
// 0x40d47b: half-rate 8-bit sample, every byte twice (an odd length leaves the last byte as found in a fresh buffer: 0 in the reference run)
export function renderRaw(src, len) { const out = new Int8Array(len); for (let i = 0; i < len >> 1; i++) out[2 * i] = out[2 * i + 1] = src[i]; return out; }

// whole bank (Uint8Array of BANK_SIZE) and the per-sample spans; rand = the shared generator (only the noise oscillator draws from it)
export function buildBank(rand) {
  const bank = new Uint8Array(BANK_SIZE), mod = bytes(...MODULE); bank.set(mod);
  let wp = new DataView(bank.buffer).getUint32(0x1c, true); const spans = [];
  for (const [kind, addr, len] of CALLS) {
    const s = kind === 'raw' ? renderRaw(bytes(addr, len >> 1), len) : renderSynth(parseSynth(bytes(addr, len)), rand);
    bank.set(new Uint8Array(s.buffer, s.byteOffset, s.length), wp); spans.push({ kind, addr, at: wp, len: s.length }); wp += s.length;
  }
  return { bank, spans, end: wp };
}
