// The demo's music player: a port of the original's MXM tracker player (0x40e021..0x40ef34, an assembler module of the same family as
// Heaven Seven's, here with a plain integer mixer: no MMX, no volume ramps, no envelopes evaluated). It plays the module at the start of the
// sample bank (web/audio/bank.js) and mixes 32 channels of 8/16-bit samples with linear interpolation into a 32-bit stereo buffer, converted to
// 16 bits with a clamp at +-0x7ef4 (0x40e000). Integer maths only, so the output is the original's sample for sample.
// Offsets in comments are the original's: player state = ebp (0x432262), module header copied at ebp+0x2b, channels at ebp+0x277b (0x100 each).
import { bytes } from '../fx/exedata.js';

export const RATE = 44100;
const CHANNELS = 32;
// period -> frequency: product of four nibble tables (0x40e614, tables at 0x40ef75)
let FT = null;
function freqTables() {
  if (FT) return FT;
  const b = bytes(0x40ef75, 0xa0), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const w = o => Array.from({ length: 16 }, (_, i) => dv.getUint16(o + 2 * i, true));
  return FT = [w(0), w(0x20), w(0x40), Array.from({ length: 16 }, (_, i) => dv.getUint32(0x60 + 4 * i, true))];
}
const mulShr15 = (a, b) => Math.floor(a * b / 32768) % 4294967296;   // mul + shrd 15: low 32 bits of (a*b) >> 15
function periodToStep(period) {
  const [T0, T1, T2, T3] = freqTables(), e = (period + 0x8000) >>> 0;
  let f = T3[(e >>> 12) & 15];
  f = mulShr15(f, T2[(e >>> 8) & 15]); f = mulShr15(f, T1[(e >>> 4) & 15]); f = mulShr15(f, T0[e & 15]);
  return Math.floor((Math.imul(f, 14) >>> 0) / 494) & 0xfffe;   // 16.16 step = f * 14 / 494, even (0x40ee8e)
}
// note (1-based) + relative note/finetune word -> period (0x40e76e): 16-bit arithmetic
const notePeriod = (note, relFine) => ((0x3000 - (((note - 1) << 8) + relFine)) << 16) >> 16;
const u8 = v => v & 0xff;

function newChannel() {
  return {
    active: 0, sample: 0, end: 0, loopStart: 0, flags: 0,   // +0 +1 +5 +9 +0xd; flags: 4 16-bit, 8 loop, 0x10 ping-pong, 0x20 backwards
    restart: 0, step: 0, mixVol: 0, mixPan: 0, pos: 0, frac: 0,   // +0x10 (-1 = none), +0x14, +0x16, +0x18, +0x19, +0x1d
    vol: 0, volOut: 0, pan: 0, panOut: 0, period: 0, periodOut: 0,   // +0x21 +0x22 +0x23 +0x24 +0x25 +0x29 (the *Out copies are reset every tick)
    ins: 0, insOff: 0, relFine: 0, keyOn: 0, fade: 0, defVol: 0, defPan: 0,   // +0x2d +0x2e (module offset, 0 = none) +0x32 +0x34 +0x35 +0x45 +0x46
    eff: 0, volCmd: 0, portaTarget: 0, portaSpeed: 0,   // +0x47 +0x48 +0x49 +0x4d
    volSlide: 0, globalSlide: 0, volColSlide: 0, panSlide: 0, fineVolUp: 0, fineVolDown: 0, finePortaUp: 0, finePortaDown: 0,   // +0x51..+0x56 +0x5f +0x60
    tremoloSpeed: 0, tremoloPos: 0, tremoloCtl: 0, tremoloDepth: 0, extParam: 0,   // +0x67 +0x68 +0x69 +0x6a +0x71
    retrigCount: 0, retrigInterval: 0, retrigVol: 0, lastNote: 0, offsetMem: 0, tremorCount: 0, tremorPeriod: 0, tremorOn: 0,   // +0x72..+0x7a
  };
}

export class MxmPlayer {
  constructor(bank) {   // bank: Uint8Array, module at offset 0, sample data after it
    this.bank = bank; this.s8 = new Int8Array(bank.buffer, bank.byteOffset, bank.length);
    this.dv = new DataView(bank.buffer, bank.byteOffset, bank.length);
    const d = this.dv;
    this.numOrders = d.getUint32(4, true); this.restartOrder = d.getUint32(8, true); this.numChannels = d.getUint32(0xc, true);
    this.numInstruments = d.getUint32(0x14, true); this.initSpeed = bank[0x18]; this.initBpm = bank[0x19]; this.hdrFlags = bank[0x1a];
    this.periodMin = d.getInt32(0x28, true); this.periodMax = d.getInt32(0x2c, true);
    this.tremoloTable = new Int8Array(256);   // ebp+0x477b: never filled in this build (all zero in the emulator's memory), so tremolo does nothing
    this.playing = false; this.counter = 0;   // +0x4b7f: frames left in the current tick, x256
    this.ch = Array.from({ length: CHANNELS }, newChannel);
    this.globalVol = 0; this.masterVol = 0x40;
  }
  // 0x40eeb4: start at an order
  play(order = 0) {
    this.order = order; this.jumpOrder = order; this.row = 0; this.jumpRow = 0; this.patDelay = 0;
    this.ch = Array.from({ length: CHANNELS }, newChannel);
    this.ch.forEach((c, i) => { c.pan = this.bank[0x30 + i]; });
    this.globalVol = 0x40; this.speed = this.initSpeed; this.tick = this.speed - 1; this.bpm = this.initBpm; this.rowTick = 0;
    this.rowPtr = 0; this.rows = 0; this.playing = true;
  }
  // 0x40e4f9: render n frames into out (Int32Array, interleaved stereo, frame offset o)
  render(out, o, n) {
    out.fill(0, 2 * o, 2 * (o + n));
    if (!this.playing) return;
    while (n > 0) {
      if (this.counter < 0x100) { this.doTick(); this.counter += Math.trunc(0x541d3400 / (this.bpm * 50)); }
      const c = Math.min(this.counter >>> 8, n);
      this.counter -= c << 8; n -= c; this.mix(out, o, c); o += c;
    }
  }
  // 0x40e270: add c frames of every active channel
  mix(out, o, c) {
    for (const ch of this.ch) if (ch.active) this.mixChannel(ch, out, o, c);
  }
  mixChannel(ch, out, o, n) {
    if (ch.restart !== -1) { ch.pos = ch.restart; ch.restart = -1; ch.frac = 0; }
    let left = n;
    while (left > 0) {
      const back = (ch.flags & 0x20) !== 0;
      // 64-bit step (step << 22, negated when playing backwards) as hi:lo
      let lo = (ch.step << 22) >>> 0, hi = ch.step >>> 10;
      if (back) { const l = (-lo) >>> 0; hi = (~hi + (lo === 0 ? 1 : 0)) | 0; lo = l; }
      // frames until the end (0x40e303..0x40e332), with the original's 32-bit carry-less adjustment before the 64/32 idiv
      const V = Math.floor(((ch.end - ch.pos) * 4294967296 - ch.frac) / 4194304);
      const edx = Math.floor(V / 4294967296), sstep = back ? -ch.step : ch.step;
      const eax = ((V - edx * 4294967296) + sstep - 1) >>> 0;
      let cnt = sstep === 0 ? eax | 0 : Number((BigInt(edx) * 4294967296n + BigInt(eax)) / BigInt(sstep)) | 0;
      if ((cnt >>> 0) > left) cnt = left;
      left -= cnt;
      if (cnt > 0) {
        const vol = ch.mixVol, pan = ch.mixPan, s = ch.sample;
        let volL = vol * (pan ^ 0xff), volR = vol * pan, pos = ch.pos, frac = ch.frac, k = 2 * o;
        if (ch.flags & 4) {   // 16-bit
          const d = this.dv;
          for (let i = 0; i < cnt; i++, k += 2) {
            const a = d.getInt16(s + 2 * pos, true), b = d.getInt16(s + 2 * pos + 2, true), v = a + (Math.imul(b - a, frac >>> 16) >> 16);
            out[k] += Math.imul(v, volL) >> 16; out[k + 1] += Math.imul(v, volR) >> 16;
            const f = frac + lo; frac = f >>> 0; pos = (pos + hi + (f > 0xffffffff ? 1 : 0)) | 0;
          }
        } else {   // 8-bit: volumes x256
          const b8 = this.s8; volL <<= 8; volR <<= 8;
          for (let i = 0; i < cnt; i++, k += 2) {
            const a = b8[s + pos], v = a + (Math.imul(b8[s + pos + 1] - a, frac >>> 16) >> 16);
            out[k] += Math.imul(v, volL) >> 16; out[k + 1] += Math.imul(v, volR) >> 16;
            const f = frac + lo; frac = f >>> 0; pos = (pos + hi + (f > 0xffffffff ? 1 : 0)) | 0;
          }
        }
        ch.pos = pos; ch.frac = frac; o += cnt;
      }
      // end reached? (0x40e47a)
      if (back ? ch.pos >= ch.end : ch.pos < ch.end) continue;
      if (!(ch.flags & 0x18)) { ch.active = 0; return; }
      if (ch.flags & 0x10) {   // ping-pong: reflect around the bound, swap the bounds, flip the direction
        const borrow = ch.frac !== 0 ? 1 : 0; ch.frac = (-ch.frac) >>> 0; ch.pos = (2 * ch.end - ch.pos - borrow) | 0;
        ch.flags ^= 0x20; const e = ch.end; ch.end = ch.loopStart; ch.loopStart = e;
      } else ch.pos -= ch.end - ch.loopStart;
    }
  }

  // 0x40ec88: one tick
  doTick() {
    const nc = this.numChannels, chs = this.ch;
    this.rowTick = 0;
    for (let i = 0; i < nc; i++) { const c = chs[i]; c.volOut = c.vol; c.panOut = c.pan; c.periodOut = c.period; }
    this.tick = u8(this.tick + 1);
    if (this.tick === this.speed) {
      this.tick = 0;
      if (this.patDelay) this.patDelay = u8(this.patDelay - 1);
      else { this.rowTick = 1; this.nextRow(); }
    }
    for (let i = 0; i < nc; i++) {
      const c = chs[i];
      this.volEffect(c, 0x78 + c.volCmd);
      if (c.eff < 0x34) this.effect(c, 0x34 + c.eff);
      if (c.insOff) {   // volume: channel x master x global x fade-out
        const v = (c.volOut * this.masterVol) >>> 6, dx = ((v & 0xff) * this.globalVol * c.fade) >>> 16;
        c.volOut = (dx >>> 4) & 0xff;
        if (!c.keyOn) { c.fade -= this.dv.getUint16(c.insOff + 0x64, true); if (c.fade < 0) c.fade = 0; }
      }
      c.mixVol = c.volOut; c.mixPan = c.panOut; c.step = periodToStep(c.periodOut);
    }
  }
  nextRow() {
    const d = this.dv;
    this.row++;
    if (this.jumpOrder === -1) {
      if (this.row < this.rows) return this.parseRow();
      this.jumpOrder = this.order + 1; this.jumpRow = 0;
    }
    let o = this.jumpOrder; if (o >= this.numOrders) o = this.restartOrder;   // no Bxx/Dxx in this player: orders run in sequence
    this.order = o; this.row = this.jumpRow; this.jumpOrder = -1;
    let p = d.getUint32(0x350 + 4 * this.bank[0x50 + o], true);
    this.rows = d.getUint32(p, true); p += 4;
    for (let r = this.jumpRow; r > 0; r--) { for (let b; (b = this.bank[p++]) !== 0;) p += (b & 0x20 ? 2 : 0) + (b & 0x40 ? 1 : 0) + (b & 0x80 ? 2 : 0); }
    this.rowPtr = p; this.parseRow();
  }
  // packed row: per used channel a byte (low 5 bits channel, 0x20 note+instrument, 0x40 volume, 0x80 effect+param), 0 ends the row
  parseRow() {
    const B = this.bank; let p = this.rowPtr;
    for (let i = 0; i < this.numChannels; i++) {
      const c = this.ch[i]; let note = 0, ins = 0, vol = 0, eff = 0, param = 0; c.eff = 0xff;
      const b = B[p];
      if (b !== 0 && (b & 0x1f) === i) {
        p++;
        if (b & 0x20) { note = B[p++]; ins = B[p++]; }
        if (b & 0x40) vol = B[p++];
        if (b & 0x80) { eff = B[p++]; param = B[p++]; }
        this.cell = { note, ins, vol, eff, param };
        this.trigger(c);
        c.volCmd = this.cell.vol >> 4; this.cell.vol &= 0xf;
        this.volEffect(c, 0x68 + c.volCmd);
        if (eff < 0x34) { c.eff = eff; this.effect(c, eff); }
      }
    }
    this.rowPtr = p + 1;
  }
  // 0x40e670: note / instrument of a cell
  trigger(c) {
    const C = this.cell, d = this.dv, B = this.bank;
    let porta = C.eff === 3 || C.eff === 5 || C.vol >= 0xf0, keyOff = false;
    if (C.eff === 0x14 && C.param === 0) { keyOff = true; c.keyOn = 0; }   // Kxx 0 (the note byte is kept, even 0x61)
    else if (C.note === 0x61) { C.note = 0; keyOff = true; c.keyOn = 0; }   // key-off note
    if (C.ins !== 0 && C.ins <= this.numInstruments) c.ins = C.ins;
    if (c.ins === 0) return;
    if (C.note !== 0) {
      if (C.ins) c.keyOn = 1;
      c.lastNote = C.note;
      if (C.eff === 0x31 && C.param !== 0) return;   // note delay: the note is dropped
      if (porta) c.portaTarget = notePeriod(C.note, c.relFine);
      else {
        const insOff = d.getUint32(0x150 + 4 * (c.ins - 1), true), smp = B[insOff + 4 + C.note - 1];
        if (smp >= d.getUint32(insOff, true)) return;
        const h = insOff + 0x100 + 16 * smp;
        c.active = 1; c.sample = d.getUint32(0x750 + 4 * d.getUint16(h + 0xd, true), true);
        c.loopStart = d.getUint32(h, true); c.end = d.getUint32(h + 4, true); c.flags = B[h + 8];
        if (C.ins) { c.insOff = insOff; c.defVol = B[h + 9]; c.defPan = B[h + 0xa]; }
        c.relFine = d.getUint16(h + 0xb, true);
        c.period = c.periodOut = c.portaTarget = notePeriod(C.note, c.relFine);
        let off = 0;
        if (C.eff === 9) { if (C.param) c.offsetMem = C.param; off = c.offsetMem << 8; }
        c.restart = off; c.tremoloPos = 0; c.retrigCount = 0; c.tremorCount = 0;   // (+0x64 and +0x6d are cleared too; nothing reads them)
      }
    }
    if (c.keyOn && C.ins) {
      c.vol = c.volOut = c.defVol;
      if (!(this.hdrFlags & 2)) c.pan = c.panOut = c.defPan;
      c.fade = 0x8000;   // (the envelope positions are reset here too; this player never reads them)
    }
    if (keyOff && C.ins === 0 && c.insOff && B[c.insOff + 0x6a] === 0) c.fade = 0;   // key off without a volume envelope: cut
  }
  clampPeriod(p) { if (p <= this.periodMin) p = this.periodMin; if (p >= this.periodMax) p = this.periodMax; return p; }
  // effect handlers (jump table 0x40f015): index = effect on the row tick, 0x34 + effect on every tick (row tick included, where most of them
  // only store); effect numbers are XM's (0x10 = G, 0x24 + x = Ex)
  effect(c, idx) {
    const C = this.cell, P = C ? C.param : 0, rowTick = this.rowTick;
    switch (idx) {
      case 0x03: if (P) c.portaSpeed = P << 4; break;   // tone portamento speed
      case 0x05: case 0x06: case 0x0a: if (P) c.volSlide = P; break;   // volume slide (5/6: stored, never applied)
      case 0x07: if (P & 0xf) c.tremoloDepth = (P & 0xf) << 2; if (P & 0xf0) c.tremoloSpeed = (P & 0xf0) >> 2; break;
      case 0x08: c.pan = c.panOut = P; break;
      case 0x0c: c.vol = c.volOut = Math.min(P, 0x40); break;
      case 0x0f: if (P >= 0x20) this.bpm = P; else if (P) this.speed = P; break;
      case 0x10: this.globalVol = Math.min(P, 0x40); break;
      case 0x11: if (P) c.globalSlide = P; break;
      case 0x14: case 0x2d: case 0x30: case 0x31: c.extParam = P; break;   // K / E9 / EC / ED parameter
      case 0x15: break;   // Lxx sets envelope positions, which this player never reads
      case 0x19: if (P) c.panSlide = P; break;
      case 0x1b: if (P) { c.retrigInterval = P & 0xf; c.retrigVol = P >> 4; c.retrigCount = 0; } break;
      case 0x1d: if (P) { c.tremorOn = (P >> 4) + 1; c.tremorPeriod = u8((P & 0xf) + 1 + c.tremorOn); c.tremorCount = 0; } break;
      case 0x25: if (P) c.finePortaUp = P; c.period = c.periodOut = this.clampPeriod(c.period - (c.finePortaUp << 4)); break;
      case 0x26: if (P) c.finePortaDown = P; c.period = c.periodOut = this.clampPeriod(c.period + (c.finePortaDown << 4)); break;
      case 0x2b: c.tremoloCtl = P & 3; break;
      case 0x2c: c.pan = c.panOut = u8((P << 4) | P); break;
      case 0x2e: if (P) c.fineVolUp = P; { let v = u8(c.vol + c.fineVolUp); if (v > 0x40) v = 0x40; c.vol = c.volOut = v; } break;
      case 0x2f: if (P) c.fineVolDown = P; { let v = c.vol - c.fineVolDown; if (v < 0) v = 0; c.vol = c.volOut = v; } break;
      // every tick
      case 0x34 + 0x03: this.tonePorta(c); break;
      case 0x34 + 0x07: {   // tremolo (table all zero: only the position moves)
        const ax = ((this.tremoloTable[c.tremoloPos] * ((c.tremoloDepth << 24) >> 24)) << 16) >> 16;
        let v = u8((ax >> 6) + c.volOut); if (v & 0x80) v = 0; if (v > 0x40) v = 0x40; c.volOut = v;
        if (!rowTick) c.tremoloPos = u8(c.tremoloPos + c.tremoloSpeed);
        break;
      }
      case 0x34 + 0x0a: {
        let v = c.vol; const s = c.volSlide;
        if (!rowTick) { if (!(s & 0xf0)) { v -= s; if (v < 0) v = 0; } else { v += s >> 4; if (v > 0x40) v = 0x40; } }
        c.vol = c.volOut = v; break;
      }
      case 0x34 + 0x11: {
        let v = this.globalVol; const s = c.globalSlide;
        if (!rowTick) { if (!(s & 0xf0)) { v -= s; if (v < 0) v = 0; } else { v += s >> 4; if (v > 0x40) v = 0x40; } }
        this.globalVol = v; break;
      }
      case 0x34 + 0x19: {
        let v = c.pan; const s = c.panSlide;
        if (!rowTick) { if (!(s & 0xf0)) { v += s; if (v > 0xff) v = 0xff; } else { v -= s >> 4; if (v < 0) v = 0; } }
        c.pan = c.panOut = v; break;
      }
      case 0x34 + 0x1b: this.retrig(c); break;
      case 0x34 + 0x1d:
        if (c.tremorCount >= c.tremorOn) c.volOut = 0;
        if (!rowTick) { let t = u8(c.tremorCount + 1); if (t >= c.tremorPeriod) t = 0; c.tremorCount = t; }
        break;
      case 0x34 + 0x2d: if (c.extParam && this.tick % c.extParam === 0) c.restart = 0; break;   // E9 retrigger
      case 0x34 + 0x30: if (!rowTick && this.tick === c.extParam) c.vol = c.volOut = 0; break;   // EC note cut
    }
  }
  // volume column: 0x68 + high nibble on the row tick, 0x78 + high nibble on every tick (this.cell.vol = low nibble)
  volEffect(c, idx) {
    const lo = this.cell ? this.cell.vol : 0, rowTick = this.rowTick;
    switch (idx) {
      case 0x69: case 0x6a: case 0x6b: case 0x6c: case 0x6d: {   // set volume (0x50: always 0x40, the low nibble is overwritten)
        const v = idx === 0x6d ? 0x40 : lo + 0x10 * (idx - 0x69); this.cell.vol = v; c.vol = c.volOut = v; break;
      }
      case 0x6e: case 0x6f: case 0x75: case 0x76: c.volColSlide = lo; break;   // 6/7 (volume slides: stored, never applied), d/e (pan slides)
      case 0x70: { let v = c.vol - lo; if (v < 0) v = 0; c.vol = c.volOut = v; break; }   // fine volume down
      case 0x71: { let v = u8(c.vol + lo); if (v > 0x40) v = 0x40; c.vol = c.volOut = v; break; }   // fine volume up
      case 0x74: c.pan = c.panOut = u8((lo << 4) | lo); break;
      case 0x85: { let v = c.pan; if (!rowTick) { v -= c.volColSlide; if (v < 0) v = 0; } c.pan = c.panOut = v; break; }   // pan slide left
      case 0x86: { let v = c.vol; if (!rowTick) { v += c.volColSlide; if (v > 0xff) v = 0xff; } c.pan = c.panOut = v; break; }   // pan slide right (from the VOLUME: original bug)
      case 0x87: this.tonePorta(c); break;
    }
  }
  tonePorta(c) {   // 0x40eac8
    let p = c.period;
    if (!this.rowTick && p !== c.portaTarget) {
      if (p < c.portaTarget) { p += c.portaSpeed; if (p > c.portaTarget) p = c.portaTarget; }
      else { p -= c.portaSpeed; if (p < c.portaTarget) p = c.portaTarget; }
    }
    c.period = c.periodOut = p;
  }
  retrig(c) {   // 0x40ebf3: Rxy, every x ticks restart the sample and change the volume by y
    const n = c.retrigCount; c.retrigCount = u8(n + 1);
    if (n !== c.retrigInterval) return;
    c.retrigCount = 0; c.restart = 0;
    const y = c.retrigVol; if (!(y & 7)) return;
    const ah = u8((0x80 << (y & 7)) | (0x80 >> (8 - (y & 7)))); let al = c.vol;   // rol 0x80 by y
    if (!(y & 8)) {
      if (y <= 5) al = u8(al - ah);
      if (y === 6) al = u8(((al >> 2) + al)) >> 1;
      if (y === 7) al >>= 1;
    } else {
      if (y <= 0xd) al = u8(al + ah);
      if (y === 0xe) al = u8((al >> 1) + al);
      if (y === 0xf) { al = u8(al << 1); if (!(al & 0x80)) { /* jns: keep */ } else al = u8(al - 1); }
    }
    if (al & 0x80) al = 0; if (al > 0x40) al = 0x40;
    c.vol = c.volOut = al;
  }
}

// whole render helper: s16 interleaved stereo (0x40e000's clamp)
export function toS16(mix, out16) { for (let i = 0; i < mix.length; i++) { const v = mix[i]; out16[i] = v > 0x7ef4 ? 0x7ef4 : v < -0x7ef4 ? -0x7ef4 : v; } }
