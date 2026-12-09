// Slot 24: film grain (init 0x4044a0, frame 0x40455b, command 0x4045fd). Always on.
// Init: a 512x768 byte texture, zeroed; GDI (0x40bd9a with a count of 600: helper 0x40be62) writes "3state" (0x414a88) 600 times and then
// "antimoney" (0x4110a0) 600 times in Courier height 10 (weight 100, antialiased), centred (TA_CENTER) at random points: for each copy
// y = rand() % 768 is drawn first, then x = rand() % 512. Then every byte becomes ((b & 1) * 0x3f) + (rand() & 31) (byte wrap), in address order.
// Frame: off = rand() % 0x30000; screen[i] += texture[off + i] (paddb, byte wrap) for the 512x384 screen.
// The text is blank under the emulator (no GDI); the player supplies a canvas rendering of the same strings at the same points.
export const WORDS = ['3state', 'antimoney'];
// rand: () => 0..32767 (the shared generator); drawText(placements) -> Uint8Array(512*768) of glyph coverage (only bit 0 is used) or null
export function texture(rand, drawText = null) {
  const placements = [];
  for (const word of WORDS) for (let k = 0; k < 600; k++) { const y = rand() % 768, x = rand() % 512; placements.push({ word, x, y }); }
  const T = new Uint8Array(0x60000), cov = drawText ? drawText(placements) : null;
  for (let i = 0; i < 0x60000; i++) T[i] = (((cov ? cov[i] & 1 : 0) * 0x3f) + (rand() & 31)) & 255;
  return { T, placements };
}
export const offset = rand => rand() % 0x30000;
export function frame(out, T, off) { for (let i = 0; i < 196608; i++) out[i] = (out[i] + T[off + i]) & 255; }
