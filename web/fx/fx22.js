// Slot 22 (0x4068c5): zoom/glow post-process on the finished 512x384 screen. Halve it, then four quadrants (sample position walks outwards from the centre)
// each add LUT[0x80 + bilinear(screen)] to the pixel with signed saturation (max 127; in place, so later pixels sample earlier results), finally x2.
// S = step (cmd 6, default 0xfe), F = float32 (cmd 7, default 0.14). J = low bytes of mm0..mm3 at entry, which the original never sets: J[0] = last halved byte; J[1..3] = 0 after 3D scenes, else left by slot 24 (compose.js residue).
const P = 512, f32 = Math.fround, clamp = v => v < 0 ? 0 : v > 127 ? 127 : v;
const lut = F => { const f = f32(F), L = new Uint8Array(0x100); for (let i = 0; i < 128; i++) { L[i] = clamp(Math.trunc(f32(i * f))); L[0x80 + i] = clamp(Math.trunc(f32(f32(1.1 - f) * i))); } return L; };
// The same, for single bytes of the bottom right quadrant: base(o) = screen byte before the glow, at = offsets wanted. A pixel needs four samples nearer the
// centre, which may already be processed, and so on inwards: a few hundred pixels instead of 196608.
export function glowAt(base, S, F, J, at) {
  const L = lut(F), done = new Map();
  const cell = (o, r, k) => { const y = (o >> 9) - 192, x = (o & 511) - 256; return y < r || (y === r && x < k) ? pixel(o) : base(o) >> 1; };   // processed before pixel (r, k)?
  const pixel = o => {
    let v = done.get(o); if (v !== undefined) return v;
    const r = (o >> 9) - 192, k = (o & 511) - 256, yf = (192 << 8) + r * S, xf = (256 << 8) + k * S, q = (yf >> 8) * P + (xf >> 8), fx = xf & 255, fy = yf & 255;
    const a = cell(q, r, k) << 8 | J[0], b = cell(q + 1, r, k) << 8 | J[1], c = cell(q + P, r, k) << 8 | J[2], d = cell(q + P + 1, r, k) << 8 | J[3];
    const top = a + ((b - a) >> 8) * fx, bot = c + ((d - c) >> 8) * fx, m = (top + ((bot - top) >> 8) * fy) >> 8;
    v = Math.min(127, L[0x80 + (m < 0 ? 0 : m)] + L[base(o) >> 1]); done.set(o, v); return v;
  };
  return at.map(o => Math.min(255, 2 * pixel(o) + (pixel(o - 4) >> 6)));   // the doubling adds bit 7 of the byte 4 places before
}
export function glow(A, S = 0xfe, F = f32(0.14), J = null) {
  if (!J) J = [A[0x2fffc] >> 1, 0, 0, 0];   // mm0 byte 0 at entry = lane 0 of the last halved dword (mm1..3: 0 unless the caller knows better)
  const L = lut(F);
  for (let i = 0; i < 0x30000; i++) A[i] >>= 1;
  // Bilinear sample in 8.8 on words (v<<8 | junk), as the MMX code. Its signed 16-bit saturations can never act here (the halved screen is at most 127,
  // so every word stays within +-0x7fff) and are left out; the junk can make a result slightly negative, which packuswb turns into 0.
  const W = 256, H = 192, J0 = J[0], J1 = J[1], J2 = J[2], J3 = J[3];
  const quad = (x0, y0, dx, dy, cols, xs, ys) => {             // x0,y0: first pixel; dx,dy: pixel direction; xs,ys: start of the sample position
    const stepX = dx * S; let yf = ys;
    for (let r = 0; r < H; r++) {
      const row = (yf >> 8) * P, fy = yf & 255; let xf = xs, o = (y0 + r * dy) * P + x0;
      for (let k = 0; k < cols; k++) {
        const q = row + (xf >> 8), fx = xf & 255, a = A[q] << 8 | J0, c = A[q + P] << 8 | J2;
        const top = a + (((A[q + 1] << 8 | J1) - a) >> 8) * fx, bot = c + (((A[q + P + 1] << 8 | J3) - c) >> 8) * fx;
        const m = (top + ((bot - top) >> 8) * fy) >> 8, v = L[0x80 + (m < 0 ? 0 : m)] + L[A[o]];
        A[o] = v > 127 ? 127 : v; xf += stepX; o += dx;
      }
      yf += dy * S;
    }
  };
  quad(255, 191, -1, -1, 255, (W - 1) << 8, (H - 1) << 8);     // top-left, walking up/left
  quad(256, 191, 1, -1, 256, W << 8, (H - 1) << 8);            // top-right
  quad(255, 192, -1, 1, 255, (W - 1) << 8, H << 8);            // bottom-left
  quad(256, 192, 1, 1, 256, W << 8, H << 8);                   // bottom-right
  // the x2 loop is `punpcklbw mm0,[mem]; psrlw 7`: the low byte of each word is the previous dword's output byte in that lane, so out[p] = 2*s + (out[p-4] >> 7)
  for (let i = 0; i < 0x30000; i++) { const v = A[i] * 2 + (i > 3 ? A[i - 4] >> 7 : i === 0 ? J0 >> 7 : 0); A[i] = v > 255 ? 255 : v; }
  return A;
}
