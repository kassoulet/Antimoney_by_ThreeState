// Static data of the original EXE (web/assets/exedata.bin, made by re/mkexedata.py from the UPX-decompressed image): byte ranges at their
// original addresses. bytes(addr, n) returns a view of the EXE's data at that address.
let RANGES = [];
export function setExeData(ab) {
  const dv = new DataView(ab), n = dv.getUint32(0, true); let p = 4 + 8 * n; RANGES = [];
  for (let i = 0; i < n; i++) { const a = dv.getUint32(4 + 8 * i, true), len = dv.getUint32(8 + 8 * i, true); RANGES.push({ a, len, b: new Uint8Array(ab, p, len) }); p += len; }
}
export function bytes(addr, n) {
  for (const r of RANGES) if (addr >= r.a && addr + n <= r.a + r.len) return r.b.subarray(addr - r.a, addr - r.a + n);
  throw new Error('exedata: no range for 0x' + addr.toString(16));
}
export const loadExeData = async url => setExeData(await (await fetch(url)).arrayBuffer());
