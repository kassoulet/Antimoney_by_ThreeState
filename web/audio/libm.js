// sin, tan and 2^x rounded like the C library of the reference run: the emulator answers the x87 / MSVCRT maths with the host's glibc, whose
// results are the correctly rounded doubles in practice; V8's Math.sin/Math.pow differ in the last bit on a few percent of the inputs
// (10 of the 53 pow(2, x) the music's instruments use), enough to flip a sample. So these are computed in double-double (about 106 bits)
// and rounded once. Code adapted from the workspace's kkowboyf/re/rc/js/libm.mjs (scalar double-double helpers).
const SP = 134217729, HL = new Float64Array(2);
const ddadd = (x0, x1, y0, y1) => { let s = x0 + y0; const v = s - x0; let e = (x0 - (s - v)) + (y0 - v); const t = x1 + y1, w = t - x1, f = (x1 - (t - w)) + (y1 - w);
  e += t; let s2 = s + e; e = e - (s2 - s); s = s2; e += f; s2 = s + e; HL[1] = e - (s2 - s); HL[0] = s2; };
const ddmul = (x0, x1, y0, y1) => { const p = x0 * y0; let t = SP * x0; const ah = t - (t - x0), al = x0 - ah; t = SP * y0; const bh = t - (t - y0), bl = y0 - bh;
  let e = ((ah * bh - p) + ah * bl + al * bh) + al * bl; e += x0 * y1 + x1 * y0; const s = p + e; HL[1] = e - (s - p); HL[0] = s; };
const ddmulD = (x0, x1, d) => ddmul(x0, x1, d, 0);
const dddiv = (x0, x1, y0, y1) => { const q1 = x0 / y0; ddmulD(y0, y1, q1); ddadd(x0, x1, -HL[0], -HL[1]); const r0 = HL[0], r1 = HL[1], q2 = r0 / y0; ddmulD(y0, y1, q2); ddadd(r0, r1, -HL[0], -HL[1]);
  const q3 = HL[0] / y0, s = q1 + q2, e = q2 - (s - q1); ddadd(s, e, q3, 0); };
// 1/n! as double-doubles
const INV = [[1, 0]]; { let f0 = 1, f1 = 0; for (let n = 1; n < 30; n++) { ddmulD(f0, f1, n); f0 = HL[0]; f1 = HL[1]; dddiv(1, 0, f0, f1); INV.push([HL[0], HL[1]]); } }
const P0 = 1.5707963267948966, P1 = 6.123233995736766e-17, P3 = -1.4973849048591698e-33;   // pi/2 in three parts
const LN0 = 0.6931471805599453, LN1 = 2.3190468138462996e-17;
// sin (odd) or cos (even) series of the reduced argument r0+r1, result in HL
function series(r0, r1, odd) {
  ddmul(r0, r1, r0, r1); const q0 = HL[0], q1 = HL[1]; let s0 = 0, s1 = 0;
  for (let n = odd ? 27 : 28; n >= 0; n -= 2) { ddmul(s0, s1, q0, q1); const I = INV[n], sg = (n >> 1) & 1 ? -1 : 1; ddadd(HL[0], HL[1], sg * I[0], sg * I[1]); s0 = HL[0]; s1 = HL[1]; }
  if (odd) ddmul(s0, s1, r0, r1);
}
// sin and cos of x as double-doubles: [s0, s1, c0, c1]
function sincosDD(x) {
  const k = Math.round(x / P0); ddmulD(P0, P1, k); ddadd(x, 0, -HL[0], -HL[1]); ddadd(HL[0], HL[1], -k * P3, 0); const r0 = HL[0], r1 = HL[1], q = ((k % 4) + 4) % 4;
  series(r0, r1, true); const sn0 = HL[0], sn1 = HL[1]; series(r0, r1, false); const cs0 = HL[0], cs1 = HL[1];
  const S = [[sn0, sn1], [cs0, cs1], [-sn0, -sn1], [-cs0, -cs1]][q], C = [[cs0, cs1], [-sn0, -sn1], [-cs0, -cs1], [sn0, sn1]][q];
  return [S[0], S[1], C[0], C[1]];
}
const big = x => !isFinite(x) || Math.abs(x) > 1e5;
export const sin = x => (x === 0 || big(x)) ? Math.sin(x) : sincosDD(x)[0];
export const tan = x => { if (x === 0 || big(x)) return Math.tan(x); const [s0, s1, c0, c1] = sincosDD(x); dddiv(s0, s1, c0, c1); return HL[0]; };
// 2^x (pow(2.0, x))
export function pow2(x) {
  if (!isFinite(x) || Math.abs(x) > 1000) return Math.pow(2, x);
  const n = Math.round(x), r = x - n; ddmulD(LN0, LN1, r); const r0 = HL[0], r1 = HL[1];
  let s0 = 1, s1 = 0; for (let m = 27; m >= 1; m--) { dddiv(r0, r1, m, 0); ddmul(s0, s1, HL[0], HL[1]); ddadd(1, 0, HL[0], HL[1]); s0 = HL[0]; s1 = HL[1]; }
  return (s0 + s1) * Math.pow(2, n);
}

// x87 at 24-bit precision rounds the exact result of an operation straight to a float32; when one operand is a full double (a qword constant
// or a libm result), JS's double result followed by Math.fround can round twice. These two give the single rounding: the double result is kept
// unless it sits exactly halfway between two float32 values, in which case the sign of the exact remainder decides.
const _d = new Float64Array(1), _w = new Uint32Array(_d.buffer);
const halfway = x => { _d[0] = x; return (_w[0] & 0x1fffffff) === 0x10000000; };
function fix(q, rest) {   // q = double result, rest = sign of (exact - q)
  const r = Math.fround(q); if (!rest || !halfway(q)) return r;
  const other = q - r; return (rest > 0) === (other > 0) ? Math.fround(q + other) : r;
}
export function mul24(a, b) {
  const p = a * b; let t = SP * a; const ah = t - (t - a), al = a - ah; t = SP * b; const bh = t - (t - b), bl = b - bh;
  return fix(p, ((ah * bh - p) + ah * bl + al * bh) + al * bl);
}
export function div24(a, b) {
  const q = a / b; let t = SP * q; const qh = t - (t - q), ql = q - qh; t = SP * b; const bh = t - (t - b), bl = b - bh;
  const p = q * b, e = ((qh * bh - p) + qh * bl + ql * bh) + ql * bl;   // q*b = p + e exactly
  const rem = (a - p) - e; return fix(q, b > 0 ? rem : -rem);
}
