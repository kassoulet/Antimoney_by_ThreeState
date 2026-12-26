// slot 13: four 512x384 images, added to the screen with a saturating byte add (paddusb, frame 0x401ab0).
// Command 6 sets the image index; the script enables it at order 12 and disables at 3456.
// Init 0x4019e0: each image starts filled with 0xff; 0x40c50a(buf, x, y, n) blits 1-bit bitmap n (0x40c5b8: u16 width, u16 height, then
// height rows of width/8 bytes, bit 7 = leftmost pixel, a set bit writes 0xff and a clear bit writes 0) with its top-left corner at (x, y);
// finally every byte becomes (0xff - b) & 0x7f, so only the clear bits of the bitmaps end up visible (0x7f), everything else is 0.
import { bytes } from './exedata.js';
const BITMAPS = [[0x415430, 0x120, 0xf7], [0x416330, 0xb0, 0x9f], [0x418820, 0xc0, 0xfd], [0x419c9c, 0x90, 0xe9]];   // address, x, y (pushed at 0x401a18..0x401a71)
export let IMG; // 4 x 196608
export function build() {
  IMG = new Uint8Array(4 * 196608).fill(0xff);
  BITMAPS.forEach(([addr, x, y], n) => {
    const head = bytes(addr, 4), w = head[0] | head[1] << 8, h = head[2] | head[3] << 8, bpr = w >> 3, bits = bytes(addr + 4, bpr * h), img = IMG.subarray(n * 196608);
    for (let r = 0; r < h; r++) for (let c = 0; c < bpr; c++) { const b = bits[r * bpr + c]; for (let k = 0; k < 8; k++) img[(y + r) * 512 + x + 8 * c + 7 - k] = (b >> k) & 1 ? 0xff : 0; }
  });
  for (let i = 0; i < IMG.length; i++) IMG[i] = (0xff - IMG[i]) & 0x7f;
  return IMG;
}
// the add loop runs 0x2fc4 times 16 bytes: the last 960 bytes of the screen (row 382 from x = 64, and row 383) are left alone
export function frame(idx, out) { const o = idx * 196608; for (let i = 0; i < 0x2fc40; i++) out[i] = Math.min(255, out[i] + IMG[o + i]); }
export const setImages = b => { IMG = b; };
