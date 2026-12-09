// Script-driven compositor. SCRIPT = 0x415250 table [time=order<<8|row, slot, cmd, p]; state is rebuilt from the position (seek = pure replay).
import { frame as star, overlay as text3, level as fade } from './fx03.js';
import { frame as images } from './fx13.js';
import { glow } from './fx22.js';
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
  for (const [t, slot, c, p] of SCRIPT) {
    if (t > ax) break;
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
  if (on.has(3) && ax < 0x500) s.lvl = fade(ms);   // slot 3's own fade while in the first scene
  // palette levels driven by other slots, fitted on the golden run (fbs), NOT derived from the code except slot 3's fade
  const t = (ms - 800) / 1000;
  if (on.has(11) && ROWS) s.lvl = s11.level(t11(ms));   // slot 11: max(0x82, ftol(255 - dt*0.125)), derived
  if (on.has(4)) s.lvl = TL ? new Rand(TL.st[4][n]).rand() % 100 + 100 : 100;        // slot 4 frame (0x402029): level = rand() % 100 + 100, from the shared generator
  if (on.has(15)) s.lvl = ROWS ? s15.params(ms, t0Of(0x1600)).lvl : Math.trunc(159.5 + 59.5 * Math.cos(2 * Math.PI * (t - 143.1) / 6.25)); // slot 15: ftol(sin(dt*0.001)*60+160), derived (fitted fallback without the row table)
  if (on.has(18)) { const l = s18.level(Math.max(0, ax - 1)); if (l !== null) s.lvl = l; }       // slot 18: min(255, ftol((pos-0x1a00)*2.5+100)) from 0x1a00 on, derived
  return s;
}
// clock of the last disabled frame before the command at script position t (what the slots store as their start time), on the 40 ms grid
const t0Of = t => Math.ceil(ROWS[(t >> 8 << 6) + (t & 63)] / 40) * 40 + 800 - 40;
// the row table (ms of each order*64+row, audio clock, from web/audio/music.js; video clock = audio + 800) lets slot 12 replay its tracker-dependent rotation signs; setRows before render
let ROWS = null;
export const setRows = r => { ROWS = r; };
// slot 4: needs a 256x256 0/0xff text mask (GDI text in the original, blank under the emulator): the player supplies a canvas-rendered one; without it slot 4 draws nothing
let M16 = null, S23 = null;
// slot 16 mask (128x32, 0 / nonzero: "anti", Arial bold 31 px centred, GDI in the original) and slot 23 strips (5 x 0x6000 = 1536x16, 0 / 0x65: Courier 16 px lines); the player supplies canvas approximations
let OV14 = null, S14 = null, T14 = 0;
// slot 14 overlay: 512x384 bytes (0x65 where the GDI text "heavy" / "TRAFFIC" / "reported" is, Impact 150/200/50 px), the player supplies a canvas approximation
export const setOverlay14 = o => { OV14 = o; };
export const setMask16 = m => { M16 = m; }; export const setStrips23 = s => { S23 = s; };
let T10 = null, MASK = null, TEX = null, T15 = null;
export const setMask = m => { MASK = m; };
// slot 3 text masks: [0] init string (cmd 7 era), [1] after cmd 8; 3584x200 bytes 0 / 0x65, GDI text in the original (player supplies a canvas approximation)
let T3 = null; export const setText3 = m => { T3 = m; };
// slot 18: three 512x160 text strips (0xc8 where the GDI text is: "work", "consume", "sleep" in Impact 160), added at row 96 by tracker position; the player supplies them
// slot 11 clock: ms since its first enabled frame; +400 ms is FITTED on the golden frames (99.3-99.7% pixel agreement at that offset, the original's start clock is machine dependent)
const t11 = ms => Math.max(0, ms - (t0Of(0xc00) + 40)) + 400;
let M11 = null; export const setSlot11 = meshes => { M11 = meshes; TL = CH = null; };
let STRIPS = null; export const setStrips = s => { STRIPS = s; };
const axOfClock = ms => { const R = ROWS || [0]; let lo = 0, hi = R.length - 1; const a = ms - 800; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R[m] <= a) lo = m; else hi = m - 1; } return ((lo >> 6) << 8) | (lo & 63); };
// ---- rand(): one MSVCRT generator shared by all slots, drawn in the original's order ----
// Init chain (main thread, measured on the emulator: re/fxcheck_randinit.mjs): the synth precalc draws PRECALC_RAND values before the slot inits
// (noise oscillator 0x40d26a; count = LCG steps from 1 to the state saved at CreateThread in snap.pkl), then the inits run in slot order:
// slot 4 particles (6 per particle), slot 11 mesh loader (6 per face, unused face UVs), slot 12 walkers (3 each), slot 14 walkers,
// slot 15 map (256), slot 16 srand seeds (64), slot 24 grain texture (2 per text copy, then one per byte).
export const PRECALC_RAND = 187408;
let GRAIN_TEXT = null; export const setGrainText = fn => { GRAIN_TEXT = fn; TL = CH = null; };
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
// Per-frame order on the player's 40 ms grid (frame n at video clock 800 + 40 n): the callbacks run in slot order and the ones that draw
// rand() are 4 (1 per frame), 12 (walker steps), 16 (srand(seed) then 2 per mask cell = 8192), 17 (1 or 4), 24 (1). TL.st[slot][n] = the
// generator state when slot `slot` starts frame n; slots 12 and 17 are simulated here once (logic only) so the later slots see the right state.
// The original's frame times are machine dependent, so this is the original's call order on the port's frame grid, not the original run.
let TL = null, CH = null;
const frameOf = ms => Math.max(0, Math.round((ms - 800) / 40));
function timeline() {
  if (TL || !ROWS || !M11) return TL;
  CH ||= initChain(M11);
  const N = Math.ceil((ROWS[ROWS.length - 1] + 2000) / 40), st = { 4: new Int32Array(N), 12: new Int32Array(N), 16: new Int32Array(N), 17: new Int32Array(N), 24: new Int32Array(N) };
  const G = new Rand(CH.state); let S12 = null, S17 = null;
  for (let n = 0; n < N; n++) {
    const ms = 800 + 40 * n, ax = axOfClock(ms), on = state(ax, ms, n).on;
    st[4][n] = G.s; if (on.has(4)) G.rand();
    st[12][n] = G.s;
    if (on.has(12)) { if (!S12) { S12 = fresh12(ms); S12.rand = G.rand; } s12.frame(S12, ms, ax); }
    st[16][n] = G.s; if (on.has(16)) { G.srand(CH.seeds16[s16.seedIndex(ms - t0Of(0))]); G.skip(8192); }
    st[17][n] = G.s;
    if (on.has(17)) { S17 ||= s17.newState(); s17.step(S17, ms, G.rand); } else S17 = null;
    st[24][n] = G.s; if (on.has(24)) G.rand();
  }
  TL = { N, st };
  return TL;
}
// slot 12 state from init (re-run from the saved generator state) with the disabled frame before `ms` applied (the callback stores the clock while disabled)
function fresh12(ms) { const S = s12.init(new Rand(CH.r12).rand, 840); s12.frame(S, ms - 40, 0); S.enabled = true; return S; }
let C12 = null;   // {S, n}: slot 12 replayed frame by frame, each frame from the generator state of the timeline
function slot12At(n) {
  const on = i => state(axOfClock(800 + 40 * i), 800 + 40 * i, i).on.has(12);
  let n0 = n; while (n0 > 0 && on(n0 - 1)) n0--;
  if (!C12 || C12.n0 !== n0 || C12.n > n) C12 = { S: fresh12(800 + 40 * n0), n0, n: n0 - 1 };
  const R = new Rand(); C12.S.rand = R.rand;
  while (C12.n < n) { C12.n++; R.s = TL.st[12][C12.n]; const ms = 800 + 40 * C12.n; s12.frame(C12.S, ms, axOfClock(ms)); }
  return C12.S;
}
// ms = video clock (800 + 40 n on the player's grid); grain = true to add slot 24
export function render(ax, ms, out, grain = false) {
  const n = frameOf(ms); timeline();
  const s = state(ax, ms, n); out.fill(0);
  if (s.on.has(3)) { star(ms, out, s.len5c, s.noText); if (!s.noText && ROWS && T3) text3(out, ms, t0Of(ax < 0x1000 ? 0xd80 : 0x1200), T3[s.m3]); }   // overlay: t0 = last disabled frame
  if (s.on.has(16) && ROWS && M16 && CH) s16.frame({ d: out }, ms - t0Of(0), M16, CH.seeds16);   // jittering 12x12 blocks of the word; seeds from the init chain
  if (s.on.has(4) && ROWS && MASK && CH) {                              // particles on the text mask, closed form after n frames from the enabling row
    const t0 = t0Of(0x600); TEX ||= sprite();
    slot4(CH.part, Math.max(0, Math.floor((ms - t0) / 40)), ms, t0, { d: out }, MASK, TEX);
  }
  if (s.on.has(15) && ROWS && CH) {                                // voxel terrain, map from the init chain
    T15 ||= s15.tables();
    const p = s15.params(ms, t0Of(0x1600)); s15.render(out, CH.map15, T15, p.x, p.y, p.ang);
  }
  if (s.on.has(17) && ROWS && TL) {                                // wire curve + random camera: camera state replayed from the first enabled frame, each frame from the timeline's generator state
    let n0 = n; while (n0 > 0 && state(axOfClock(760 + 40 * n0), 760 + 40 * n0, n0 - 1).on.has(17)) n0--;
    const S = s17.newState(), R = new Rand();
    for (let i = n0; i < n; i++) { R.s = TL.st[17][i]; s17.step(S, 800 + 40 * i, R.rand); }
    R.s = TL.st[17][n]; s17.frame(S, ms, R.rand, { d: out, pitch: 512, w: 512, h: 384 });
  }
  if (s.on.has(18) && ROWS) {                                      // 3 wire curves with the 13 pixel brush, T = ms since the first enabled frame
    s18.render(ms - (t0Of(0x1800) + 40), { d: out });
    const pos = Math.max(0, ax - 1), st = pos < 0x1900 ? 0 : pos < 0x1a00 ? 1 : pos < 0x1c00 ? 2 : -1;
    if (STRIPS && st >= 0) s18.strip(out, STRIPS[st]);
  }
  if (s.on.has(5)) slot5(ms, Math.max(0, ax - 1), { d: out, pitch: 512, w: 512, h: 384 });   // textured sphere (0x40c282 returns the position - 1)
  if (s.on.has(10) && ROWS) s10.frame({ d: out }, ms, t0Of(0x1400) + 40, T10 ||= s10.sprites());   // additive sprite ribbon; t0 = first enabled frame (0x402270)
  if (s.on.has(11) && ROWS && M11) s11.render(M11, t11(ms), { d: out, pitch: 512, w: 512, h: 384 });   // 102 flat meshes, keyframe camera, t0 = first enabled frame
  if (s.on.has(12) && TL) s12.render(slot12At(n), { d: out, pitch: 512, w: 512, h: 384 });   // 3D snakes + cubes, additive 0x3f
  if (s.on.has(14) && ROWS && CH) {                                      // 300 walkers on linked grids + 5 boxes: walker state replayed on the 40 ms grid from the first enabled frame (seeded rand: start differs from the original run)
    const t0 = t0Of(0x200) + 40;
    if (!S14 || ms < T14) { S14 = s14.init(new Rand(CH.r14).rand); T14 = t0 - 40; }   // walkers from the init chain (slot 14 draws no rand() per frame)
    const tc = Math.max(ms, t0);
    for (T14 += 40; T14 <= tc; T14 += 40) s14.update(S14, T14);
    T14 -= 40;
    s14.render(S14, Math.max(0, ax - 1), { d: out }, s.ov14 ? OV14 : null);
  }
  if (s.on.has(13)) images(s.img, out);
  if (s.on.has(22)) glow(out, s.glowS, s.glowF);                 // slot 22 runs after slots 0..21 and before 23, 24
  if (s.on.has(23) && ROWS && S23) s23.frame({ d: out }, ms - (t0Of(0x1000) + 40), S23, s.y23);   // scrolling text lines, t0 = first enabled frame
  if (grain && s.on.has(24) && TL) s24.frame(out, CH.grain, s24.offset(new Rand(TL.st[24][n]).rand));   // grain texture at rand() % 0x30000
  return s.lvl;
}
