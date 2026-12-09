#!/usr/bin/env python3
"""mkexedata.py IMAGE OUT - copy static data ranges of the original EXE into web/assets/exedata.bin.
IMAGE = re/unp/image.bin, the EXE's own image after UPX decompression (unpack_upx_pe.py; 0x400000-based). The ranges are the EXE's
initialised data (bitmaps, mesh stream, music data); nothing here is program state captured at run time.
Format: u32 count, count x (u32 address, u32 length), then the bytes of each range in order."""
import sys, struct
RANGES = [
    (0x411464, 0x3619, 'slot 11 mesh stream (3DS-like chunks, loader 0x407d80)'),
    (0x415430, 0x41b7c4 - 0x415430, 'slot 13: four 1-bit bitmaps (u16 w, u16 h, rows of w/8 bytes, MSB = left), blitted by 0x40c5b8'),
    (0x40ef75, 0x40f015 - 0x40ef75, 'music: period -> frequency nibble tables of the MXM player (0x40e614): 3 x 16 u16 then 16 u32'),
    (0x41b810, 0x427064 - 0x41b810, 'music: MXM module (0x901d bytes), 6 half-rate 8-bit samples (0x424870..), 11 instrument parameter blocks (0x426a68..), read by the precalc 0x40d640'),
]
d = open(sys.argv[1], 'rb').read()
out = struct.pack('<I', len(RANGES)) + b''.join(struct.pack('<II', a, n) for a, n, _ in RANGES) + b''.join(d[a - 0x400000:a - 0x400000 + n] for a, n, _ in RANGES)
open(sys.argv[2], 'wb').write(out)
for a, n, w in RANGES: print(hex(a), n, w)
