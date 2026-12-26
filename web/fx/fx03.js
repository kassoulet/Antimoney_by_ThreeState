// Slot 3 of 3s-money (init 0x401220, frame 0x401390, star lines 0x401000): a 256x256 byte texture gets additive (saturating, +0x3f) horizontal and vertical
// lines every frame; the screen is that texture seen through a 512x384 polar warp table (angle -> row, radius -> column). Times are timeGetTime()/10 (centiseconds).
// A picture shows the texture drawn during the picture before (the line drawing comes after the warp). x87 ops are rounded to f32 (the reference FPU is single precision); the warp table W is bit-exact vs the original's memory.
const f32 = Math.fround, LG = Array.from({ length: 120 }, (_, i) => f32(Math.log10(i + 1)));
export const W = new Uint16Array(512 * 384);
for (let y = 0; y < 384; y++) { const Y = f32((y - 192) * f32(0.003125)); for (let x = 0; x < 512; x++) {
  const X = f32((x - 256) * f32(0.003125));
  W[y * 512 + x] = (Math.trunc(Math.sqrt(X * X + Y * Y) * 255) - (Math.trunc((Math.atan2(Y, X) + Math.PI / 2) * (4 / Math.PI) * -255) << 8)) & 0xffff; } }
export function tex(t, len5c = 0, noText = true) {          // t = centiseconds; returns the 64 KB texture
  const T = new Uint8Array(65536), add = i => { T[i] = Math.min(255, T[i] + 0x3f); };
  const hl = (y, n) => { if (y >= 0 && y <= 255) for (let i = 0; i < n; i++) add((y << 8) + i); };
  const vl = (x, n) => { if (x >= 0 && x <= 255) for (let i = 0; i < n; i++) add(x + 256 * i); };
  const a = f32(t * 0.005), C = f32(f32(Math.sin(a) * 40) + 50), D = f32(f32(Math.cos(a) * 40) + 50), ebx = 100 - Math.trunc(f32(Math.sin(f32(t * f32(0.01))) * -50));
  for (let k = 1; k <= 119; k++) {                          // 119 iterations: v = log10(120) - log10(120-k), every x87 op rounded to f32
    const v = f32(LG[119] - LG[119 - k]), n0 = 100 - Math.trunc(f32(Math.sin(f32(f32(k * f32(0.01)) + a)) * -128)), ebp = Math.trunc(f32(v * C));
    if (noText) { hl(ebx - ebp, n0); hl(ebx + ebp, n0); }
    const n = len5c > 0 ? Math.trunc(len5c) : n0, e = Math.trunc(f32(v * D)); vl(ebx - e, n); vl(e + ebx, n);
  }
  return T;
}
// prev = clock of the previous picture
export function frame(prev, out, len5c = 0, noText = true) { const T = tex(Math.floor(prev / 10), len5c, noText); for (let i = 0; i < out.length; i++) out[i] = T[W[i]]; return out; }
// Palette (0x40c691(v)): indices < v white, the rest black; v = clamp(ftol(320 - 10 * (ms - t0) * 0.002f), 100, 255), f32 ops, while the music position is < 0x500; t0 = clock when slot 3 was enabled (800 ms in the golden run).
export const level = (ms, t0 = 800) => Math.max(100, Math.min(255, Math.trunc(f32(320 - f32(10 * (ms - t0) * f32(0.002))))));
// Text overlay (mode 7, cmd 7 p != 0; frame 0x401390 tail 0x40146f..): a 3584x200 byte mask (0x65 where GDI text is) is added with byte wrap (paddb-like, no saturation) to screen rows 92..291,
// scrolled left by ftol(f32(dt*0.2)) % 3072 px, dt = clock - t0 (t0 = last frame with the slot disabled). Runs on the finished screen at the CURRENT clock (the star above is the previous frame's texture).
export const scroll = (ms, t0) => Math.trunc(Math.fround(Math.max(0, ms - t0) * Math.fround(0.2))) % 3072;
export function overlay(out, ms, t0, M) {
  const off = scroll(ms, t0);
  for (let r = 0; r < 200; r++) for (let x = 0; x < 512; x++) { const i = (92 + r) * 512 + x; out[i] = (out[i] + M[r * 3584 + x + off]) & 255; }
  return out;
}
