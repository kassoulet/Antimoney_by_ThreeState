// The C runtime's rand()/srand() as MSVCRT implements them: one 32-bit state, s = s*214013 + 2531011, rand() = (s >> 16) & 0x7fff.
// The original has one generator for the main thread, shared by every effect slot (srand is only called by slot 16's frame), so the
// port keeps one generator too and draws from it in the original's call order (see compose.js: init chain and per-frame order).
export class Rand {
  constructor(seed = 1) { this.s = seed | 0; this.rand = this.rand.bind(this); }
  rand() { this.s = (Math.imul(this.s, 214013) + 2531011) | 0; return (this.s >>> 16) & 0x7fff; }
  srand(v) { this.s = v | 0; }
  skip(n) { for (let i = 0; i < n; i++) this.s = (Math.imul(this.s, 214013) + 2531011) | 0; return this; }
}
