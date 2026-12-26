// Script-driven compositor. SCRIPT = 0x415250 table [time=order<<8|row, slot, cmd, p]; state is rebuilt from the position (seek = pure replay).
import { frame as star, overlay as text3, scroll as scroll3, level as fade, tex as starTexture, W as WARP } from './fx03.js';
import { frame as images } from './fx13.js';
import { glow, glowAt } from './fx22.js';
import * as s12 from './slot12.js';
import * as s24 from './slot24.js';
import { Rand } from './rand.js';
import { frame as slot5 } from './slot5.js';
import { sprite, particles, frame as slot4 } from './slot4.js';
import * as s15 from './slot15.js';
import * as s18 from './slot18.js';
import * as s11 from './slot11.js';
import * as s17 from './slot17.js';
import * as s10 from './slot10.js';
import * as s16 from './slot16.js';
import * as s23 from './slot23.js';
import * as s14 from './slot14.js';
export const SCRIPT = [[0,2,2,2],[0,0,2,100],[0,24,0,1],[0,1,0,1],[0,3,0,1],[0,16,0,1],[512,16,0,0],[512,0,2,100],[512,3,0,0],[512,14,0,1],[544,14,6,1],[576,14,6,1],[1024,14,0,0],[1024,5,0,1],[1024,22,0,1],[1024,5,6,1],[1024,22,6,244],[1024,22,7,.14],[1536,5,0,0],[1536,22,0,0],[1536,4,0,1],[2048,4,0,0],[2048,0,2,100],[2048,12,0,1],[3072,12,0,0],[3072,0,2,255],[3072,11,0,1],[3072,13,0,1],[3072,13,6,0],[3104,13,6,1],[3328,13,6,2],[3360,13,6,3],[3456,13,0,0],[3456,11,0,0],[3456,0,2,100],[3456,3,0,1],[3456,3,7,1],[3456,3,6,256],[4096,3,0,0],[4096,23,0,1],[4096,22,6,244],[4096,22,7,.14],[4096,22,0,1],[4096,17,0,1],[4608,17,0,0],[4608,3,0,1],[4608,3,8,1],[4608,3,6,256],[5120,3,0,0],[5120,22,0,0],[5120,10,0,1],[5120,23,6,136],[5632,10,0,0],[5632,23,6,300],[5632,23,0,0],[5632,15,0,1],[6144,15,0,0],[6144,0,2,100],[6144,18,0,1]];
// state at script position ax (order<<8|row) and clock ms: enabled slots, image index, palette level
export function state(ax, ms, n = frameOf(ms)) {
  const on = new Set(), s = { on, img: 0, lvl: 0, len5c: 0, noText: true, m3: 0, ov14: false, glowS: 0xfe, glowF: Math.fround(0.14), y23: 300 };
  const pos = position(ax);
  for (const [t, slot, c, p] of SCRIPT) {
    if (t > pos) break;
    if (c === 0) { p === 1 ? on.add(slot) : on.delete(slot); }
    else if (slot === 3 && c === 6) s.len5c = p;          // 0x42725c: fixed length of the vertical lines
    else if (slot === 3 && c === 8) s.m3 = 1;               // 0x401500 cmd 8: re-render the text mask with "work consume sleep " x4 (Impact 200 at x 0) instead of the init string at x 512
    else if (slot === 3 && c === 7) s.noText = p === 0;    // 0x427269: text overlay mode (horizontal lines off; overlay = text3 below)
    else if (slot === 14 && c === 6) s.ov14 = !s.ov14;      // 0x406850 cmd 6 toggles [0x42ba14]: the text overlay (GDI text, paddb over the picture)
    else if (slot === 22 && c === 6) s.glowS = Math.trunc(p);   // step of the zoom
    else if (slot === 22 && c === 7) s.glowF = Math.fround(p);  // LUT slope
    else if (slot === 23 && c === 6) s.y23 = p;               // 0x42b8a4: first row of the text lines (float, 300 at init)
    else if (slot === 13 && c === 6) s.img = p;
    else if (slot === 0 && c === 2) s.lvl = Math.trunc(p);
  }
  if (on.has(3) && pos < 0x500) s.lvl = fade(ms);   // slot 3's own fade while in the first scene
  // palette levels driven by other slots, fitted on the golden run (fbs), NOT derived from the code except slot 3's fade
  const t = (ms - 800) / 1000;
  if (on.has(11) && ROWS) s.lvl = s11.level(t11(ms));   // slot 11: max(0x82, ftol(255 - dt*0.125)), derived
  if (on.has(4)) s.lvl = TL ? new Rand(TL.st[4][n]).rand() % 100 + 100 : 100;        // slot 4 frame (0x402029): level = rand() % 100 + 100, from the shared generator
  if (on.has(15)) s.lvl = ROWS ? s15.params(ms, t0Of(0x1600)).lvl : Math.trunc(159.5 + 59.5 * Math.cos(2 * Math.PI * (t - 143.1) / 6.25)); // slot 15: ftol(sin(dt*0.001)*60+160), derived (fitted fallback without the row table)
  if (on.has(18)) { const l = s18.level(pos); if (l !== null) s.lvl = l; }       // slot 18: min(255, ftol((pos-0x1a00)*2.5+100)) from 0x1a00 on, derived
  return s;
}
// ---- picture clock ----
// The original draws as fast as it can (no Flip, no vertical-blank wait, no limiter) and reads timeGetTime (whole ms) in every effect. The player draws
// RATE pictures per second: picture n is drawn at clock tick(n). Node tools can ask for another rate (setRate(25) = the 40 ms captures).
// HELD: the two motions the original advances once per picture (slot 4's particles, slot 17's camera jumps) keep the speed they have at HELD_RATE pictures/s;
// setRate(rate, false) runs the original's own rule instead (needed to compare with the original, re/runcheck.mjs).
export const HELD_RATE = 25;
export let RATE = 60; let HELD = true;
export const setRate = (rate, held = true) => { RATE = rate; HELD = held; TL = S14 = C12 = null; RES.clear(); };
export const tick = n => 800 + Math.floor(n * 1000 / RATE);
const frameOf = ms => Math.max(0, Math.round((ms - 800) * RATE / 1000));
// what 0x40c282 returns, and what the script loop compares with: the tracker position - 1 (not below 0). So a command at 0x200 runs when row 1 of order 2
// is reached, and one at 0xd80 (a row that does not exist) at the first row of order 14 (+ 1).
const position = ax => Math.max(0, ax - 1);
const ROW_OF = new Map();
const rowMs = t => { if (!ROW_OF.has(t)) { let i = 0; while (position((i >> 6) << 8 | (i & 63)) < t) i++; ROW_OF.set(t, i); } return ROWS[ROW_OF.get(t)]; };
const firstOn = t => Math.ceil(rowMs(t) * RATE / 1000);         // first picture with the script command at position t executed
const tOn = t => tick(firstOn(t)), t0Of = t => tick(firstOn(t) - 1);   // its clock, and the clock of the picture before (what a slot stores while it is off)
// the row table (ms of each order*64+row, audio clock, from web/audio/music.js; video clock = audio + 800) lets slot 12 replay its tracker-dependent rotation signs; setRows before render
let ROWS = null;
export const setRows = r => { ROWS = r; RES.clear(); };
// slot 4: needs a 256x256 0/0xff text mask (GDI text in the original, blank under the emulator): the player supplies a canvas-rendered one; without it slot 4 draws nothing
let M16 = null, S23 = null;
// slot 16 mask (128x32, 0 / nonzero: "anti", Arial bold 31 px centred, GDI in the original) and slot 23 strips (5 x 0x6000 = 1536x16, 0 / 0x65: Courier 16 px lines); the player supplies canvas approximations
let OV14 = null, S14 = null, N14 = 0;   // slot 14's walkers and the picture they are at
// slot 14 overlay: 512x384 bytes (0x65 where the GDI text "heavy" / "TRAFFIC" / "reported" is, Impact 150/200/50 px), the player supplies a canvas approximation
export const setOverlay14 = o => { OV14 = o; };
export const setMask16 = m => { M16 = m; }; export const setStrips23 = s => { S23 = s; };
let T10 = null, MASK = null, TEX = null, T15 = null;
export const setMask = m => { MASK = m; };
// slot 3 text masks: [0] init string (cmd 7 era), [1] after cmd 8; 3584x200 bytes 0 / 0x65, GDI text in the original (player supplies a canvas approximation)
let T3 = null; export const setText3 = m => { T3 = m; RES.clear(); };
// slot 18: three 512x160 text strips (0xc8 where the GDI text is: "work", "consume", "sleep" in Impact 160), added at row 96 by tracker position; the player supplies them
// slot 11 clock: ms since its first enabled frame ([0x42b774], 0x403e40)
const t11 = ms => Math.max(0, ms - tOn(0xc00));
let M11 = null; export const setSlot11 = meshes => { M11 = meshes; TL = CH = null; };
let STRIPS = null; export const setStrips = s => { STRIPS = s; };
const axOfClock = ms => { const R = ROWS || [0]; let lo = 0, hi = R.length - 1; const a = ms - 800; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R[m] <= a) lo = m; else hi = m - 1; } return ((lo >> 6) << 8) | (lo & 63); };
// ---- rand(): one MSVCRT generator shared by all slots, drawn in the original's order ----
// Init chain (main thread, measured on the emulator: re/fxcheck_randinit.mjs): the synth precalc draws PRECALC_RAND values before the slot inits
// (noise oscillator 0x40d26a; count = LCG steps from 1 to the state saved at CreateThread in snap.pkl), then the inits run in slot order:
// slot 4 particles (6 per particle), slot 11 mesh loader (6 per face, unused face UVs), slot 12 walkers (3 each), slot 14 walkers,
// slot 15 map (256), slot 16 srand seeds (64), slot 24 grain texture (2 per text copy, then one per byte).
export const PRECALC_RAND = 187408;
let GRAIN_TEXT = null; export const setGrainText = fn => { GRAIN_TEXT = fn; TL = CH = null; RES.clear(); };
export function initChain(meshes11, drawText = GRAIN_TEXT) {
  const G = new Rand(1).skip(PRECALC_RAND), C = {};
  C.part = particles(G.rand);                                                 // slot 4 init 0x401d11
  G.skip(6 * meshes11.reduce((n, m) => n + m.faces.length, 0));              // slot 11 init 0x403d70 (loader 0x407ba5)
  C.r12 = G.s; C.s12 = s12.init(G.rand, 840);                                 // slot 12 init 0x402a40 (now = timeGetTime at init: not known, 840)
  C.r14 = G.s; C.s14 = s14.init(G.rand);                                      // slot 14 init 0x406190
  C.map15 = s15.init(G.rand);                                                 // slot 15 init 0x407020
  C.seeds16 = Array.from({ length: 64 }, G.rand);                             // slot 16 init 0x4015d0
  const g = s24.texture(G.rand, drawText); C.grain = g.T; C.placements = g.placements;   // slot 24 init 0x4044a0
  C.state = G.s;
  return C;
}
// Per-frame order on the player's picture clock (picture n at video clock tick(n)): the callbacks run in slot order and the ones that draw
// rand() are 4 (1 per frame), 12 (walker steps), 16 (srand(seed) then 2 per mask cell = 8192), 17 (1 or 4), 24 (1). TL.st[slot][n] = the
// generator state when slot `slot` starts frame n; slots 12 and 17 are simulated here once (logic only) so the later slots see the right state.
// The original's frame times are machine dependent, so this is the original's call order on the port's picture clock, not the original run.
let TL = null, CH = null;
// slot 17: chance (of 32768) that the camera jumps in a picture; held = the same number of jumps per second as at HELD_RATE
// (the timeline always draws by the original's rule: a held jump is one of the original's, with the same draws, so rand() stays in step for the other slots)
const jump17 = () => HELD ? s17.JUMP * HELD_RATE / RATE : s17.JUMP;
function timeline() {
  if (TL || !ROWS || !M11) return TL;
  CH ||= initChain(M11);
  const N = Math.ceil((ROWS[ROWS.length - 1] + 2000) * RATE / 1000), st = { 4: new Int32Array(N), 12: new Int32Array(N), 16: new Int32Array(N), 17: new Int32Array(N), 24: new Int32Array(N) };
  const G = new Rand(CH.state); let S12 = null, S17 = null;
  for (let n = 0; n < N; n++) {
    const ms = tick(n), ax = axOfClock(ms), on = state(ax, ms, n).on;
    st[4][n] = G.s; if (on.has(4)) G.rand();
    st[12][n] = G.s;
    if (on.has(12)) { if (!S12) { S12 = fresh12(n); S12.rand = G.rand; } s12.frame(S12, ms, position(ax)); }
    st[16][n] = G.s; if (on.has(16)) { G.srand(CH.seeds16[s16.seedIndex(ms - t0Of(0))]); G.skip(8192); }
    st[17][n] = G.s;
    if (on.has(17)) { S17 ||= s17.newState(); s17.step(S17, ms, G.rand); } else S17 = null;
    st[24][n] = G.s; if (on.has(24)) G.rand();
  }
  TL = { N, st };
  return TL;
}
// slot 12 state from init (re-run from the saved generator state) with the disabled frame before picture n applied (the callback stores the clock while disabled)
function fresh12(n) { const S = s12.init(new Rand(CH.r12).rand, 840); s12.frame(S, tick(n - 1), 0); S.enabled = true; return S; }
let C12 = null;   // {S, n}: slot 12 replayed frame by frame, each frame from the generator state of the timeline
function slot12At(n) {
  const n0 = Math.min(n, firstOn(0x800));
  if (!C12 || C12.n0 !== n0 || C12.n > n) C12 = { S: fresh12(n0), n0, n: n0 - 1 };
  const R = new Rand(); C12.S.rand = R.rand;
  while (C12.n < n) { C12.n++; R.s = TL.st[12][C12.n]; const ms = tick(C12.n); s12.frame(C12.S, ms, position(axOfClock(ms))); }
  return C12.S;
}
// slot 3 shows the texture drawn during the picture before; when it is switched on again that is the last one of its previous scene
const starPicture = n => { if (ROWS) for (const [on, off] of [[0xd80, 0x200], [0x1200, 0x1000]]) if (n === firstOn(on)) return firstOn(off) - 1; return n - 1; };
const textStart = ax => t0Of(position(ax) < 0x1000 ? 0xd80 : 0x1200);   // clock at which slot 3's text scroll starts
// The glow (slot 22) reads registers mm1..mm3 before setting them (fx22.js). After slots 5 and 17 their low bytes are 0 (the 3D code's x87 values), but slot 3 leaves
// them alone (orders 18-19), so they still hold what slot 24 loaded for the last 32 bytes of the PREVIOUS picture: the bytes at 0x2ffe0 and 0x2ffe8 before
// the grain and the one at 0x2ffe8 after it. residue(n) = [mm1, mm2, mm3] for picture n. It depends on the picture before, back to the start of the scene, so it
// is followed picture by picture, computing only those screen bytes, and kept.
const RES = new Map();
function residue(n) {
  const n0 = Math.min(n, firstOn(0x1200)); let i = n; while (i > n0 && !RES.has(i)) i--;
  for (; i <= n; i++) {
    if (RES.has(i)) continue;
    let a, b;
    if (i === n0) { const o = new Uint8Array(196608); render(axOfClock(tick(i - 1)), tick(i - 1), o); a = o[0x2ffe0]; b = o[0x2ffe8]; }
    else {
      const p = i - 1, ax = axOfClock(tick(p)), s = state(ax, tick(p), p), q = starPicture(p), sq = state(axOfClock(tick(q)), tick(q), q);
      const T = starTexture(Math.floor(tick(q) / 10), sq.len5c, sq.noText), off = scroll3(tick(p), textStart(ax)), M = !s.noText && T3 && T3[s.m3];
      const base = o => { const y = (o >> 9) - 92; return (T[WARP[o]] + (M && y >= 0 && y < 200 ? M[y * 3584 + (o & 511) + off] : 0)) & 255; };
      [a, b] = glowAt(base, s.glowS, s.glowF, [base(0x2fffc) >> 1, ...RES.get(p)], [0x2ffe0, 0x2ffe8]);
    }
    RES.set(i, [a, (b + CH.grain[s24.offset(new Rand(TL.st[24][i - 1]).rand) + 0x2ffe8]) & 255, b]);
  }
  return RES.get(n);
}
// tracker position (order << 8 | row) at video clock ms, and the generator's state after picture n (node tools)
export const positionAt = axOfClock;
export function randAfter(n) { const on = state(axOfClock(tick(n)), tick(n), n).on, R = new Rand(timeline().st[24][n]); if (on.has(24)) R.rand(); return R.s; }
// ms = video clock (tick(n)); grain = true to add slot 24
export function render(ax, ms, out, grain = false) {
  const n = frameOf(ms); timeline();
  const s = state(ax, ms, n); out.fill(0);
  if (s.on.has(3)) {
    const p = starPicture(n), q = p < n - 1 ? state(axOfClock(tick(p)), tick(p), p) : s;
    star(ms - (tick(n) - tick(p)), out, q.len5c, q.noText); if (!s.noText && ROWS && T3) text3(out, ms, textStart(ax), T3[s.m3]);
  }   // overlay: t0 = last disabled frame
  if (s.on.has(16) && ROWS && M16 && CH) s16.frame({ d: out }, ms - t0Of(0), M16, CH.seeds16);   // jittering 12x12 blocks of the word; seeds from the init chain
  if (s.on.has(4) && ROWS && MASK && CH) {                              // particles on the text mask, closed form after n frames from the enabling row
    const t0 = t0Of(0x600); TEX ||= sprite();
    // the original moves every particle once per picture: held at HELD_RATE steps/s (the step count is then a fraction)
    slot4(CH.part, Math.max(0, HELD ? (ms - t0) * HELD_RATE / 1000 : n - firstOn(0x600)), ms, t0, { d: out }, MASK, TEX);
  }
  if (s.on.has(15) && ROWS && CH) {                                // voxel terrain, map from the init chain
    T15 ||= s15.tables();
    const p = s15.params(ms, t0Of(0x1600)); s15.render(out, CH.map15, T15, p.x, p.y, p.ang);
  }
  if (s.on.has(17) && ROWS && TL) {                                // wire curve + random camera: camera state replayed from the first enabled frame, each frame from the timeline's generator state
    const n0 = Math.min(n, firstOn(0x1000));
    const S = s17.newState(), R = new Rand();
    for (let i = n0; i < n; i++) { R.s = TL.st[17][i]; s17.step(S, tick(i), R.rand, jump17()); }
    R.s = TL.st[17][n]; s17.frame(S, ms, R.rand, { d: out, pitch: 512, w: 512, h: 384 }, jump17());
  }
  if (s.on.has(18) && ROWS) {                                      // 3 wire curves with the 13 pixel brush, T = ms since the first enabled frame
    s18.render(ms - tOn(0x1800), { d: out });
    const pos = position(ax), st = pos < 0x1900 ? 0 : pos < 0x1a00 ? 1 : pos < 0x1c00 ? 2 : -1;
    if (STRIPS && st >= 0) s18.strip(out, STRIPS[st]);
  }
  if (s.on.has(5)) slot5(ms, position(ax), { d: out, pitch: 512, w: 512, h: 384 });   // textured sphere (0x40c282 returns the position - 1)
  if (s.on.has(10) && ROWS) s10.frame({ d: out }, ms, tOn(0x1400), T10 ||= s10.sprites());   // additive sprite ribbon; t0 = first enabled frame (0x402270)
  if (s.on.has(11) && ROWS && M11) s11.render(M11, t11(ms), { d: out, pitch: 512, w: 512, h: 384 });   // 102 flat meshes, keyframe camera, t0 = first enabled frame
  if (s.on.has(12) && TL) s12.render(slot12At(n), { d: out, pitch: 512, w: 512, h: 384 });   // 3D snakes + cubes, additive 0x3f
  if (s.on.has(14) && ROWS && CH) {                                      // 300 walkers on linked grids + 5 boxes: walker state replayed picture by picture from the first enabled one
    const n0 = firstOn(0x200);
    if (!S14 || n < N14) { S14 = s14.init(new Rand(CH.r14).rand); N14 = n0 - 1; }   // walkers from the init chain (slot 14 draws no rand() per frame)
    while (N14 < Math.max(n, n0)) s14.update(S14, tick(++N14));
    s14.render(S14, position(ax), { d: out }, s.ov14 ? OV14 : null);
  }
  if (s.on.has(13)) images(s.img, out);
  if (s.on.has(22)) glow(out, s.glowS, s.glowF, s.on.has(3) && ROWS && TL ? [out[0x2fffc] >> 1, ...residue(n)] : null);                 // slot 22 runs after slots 0..21 and before 23, 24
  if (s.on.has(23) && ROWS && S23) s23.frame({ d: out }, ms - tOn(0x1000), S23, s.y23);   // scrolling text lines, t0 = first enabled frame
  if (grain && s.on.has(24) && TL) s24.frame(out, CH.grain, s24.offset(new Rand(TL.st[24][n]).rand));   // grain texture at rand() % 0x30000
  return s.lvl;
}
