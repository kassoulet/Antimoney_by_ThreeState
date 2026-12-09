// The soundtrack rendered by the ported synth (bank.js + mxm.js), laid out on the original's audio-thread clock: the thread (0x40e161) renders
// what the DirectSound play cursor has consumed, in pieces of (cursor & ~31 bytes) - last, every ~25 ms; the music starts when the main thread
// calls play(order 0) after the loading screen and the effects' inits. In the reference run (re/emu.py, ideal 25 ms thread) that was before
// thread iteration 34, i.e. 36376 frames (0.825 s) of silence first: kept here so the audio clock means what it meant there (the scene
// script's row times, the video offset). That lead-in is machine dependent in the original.
import { buildBank } from './bank.js';
import { MxmPlayer, RATE } from './mxm.js';
export { RATE };
export const PLAY_ITERATION = 34;
const cursorFrames = k => Math.trunc(k * 25 * RATE / 1000) & ~7;   // play cursor after k iterations, in frames, & ~31 bytes

// rand: the shared generator at state 1 (the precalc is the first to draw from it). Returns { left, right } (Float32Array), the position
// copies the thread publishes (0x40e500: row and order before each piece) as rows[order*64 + row] = first clock in ms where they show up,
// and the frame count of the lead-in.
export function renderSong(rand, seconds) {
  const { bank } = buildBank(rand), P = new MxmPlayer(bank), total = Math.round(seconds * RATE);
  const left = new Float32Array(total), right = new Float32Array(total), rows = [0];
  let mix = new Int32Array(2 * 4096);
  for (let k = 1, done = 0; done < total; k++) {
    if (k === PLAY_ITERATION) P.play(0);
    if (P.playing) { const i = P.order * 64 + P.row; if (rows[i] === undefined) rows[i] = k * 25; }
    const n = Math.min(cursorFrames(k) - done, total - done);
    if (2 * n > mix.length) mix = new Int32Array(2 * n);
    P.render(mix, 0, n);
    for (let j = 0; j < n; j++) {   // 0x40e000: clamp to +-0x7ef4, then s16 -> float
      let a = mix[2 * j], b = mix[2 * j + 1];
      a = a > 0x7ef4 ? 0x7ef4 : a < -0x7ef4 ? -0x7ef4 : a; b = b > 0x7ef4 ? 0x7ef4 : b < -0x7ef4 ? -0x7ef4 : b;
      left[done + j] = a / 32768; right[done + j] = b / 32768;
    }
    done += n;
  }
  return { left, right, rows, lead: cursorFrames(PLAY_ITERATION - 1) };
}

// FNV-1a over the s16 samples (L, R interleaved): lets tools/fftest.mjs compare the page's synth output with node's
export function songHash(L, R) {
  let h = 0x811c9dc5;
  const add = v => { const x = Math.round(v * 32768) & 0xffff; h = Math.imul(h ^ (x & 0xff), 16777619); h = Math.imul(h ^ (x >> 8), 16777619); };
  for (let i = 0; i < L.length; i++) { add(L[i]); add(R[i]); }
  return h >>> 0;
}
