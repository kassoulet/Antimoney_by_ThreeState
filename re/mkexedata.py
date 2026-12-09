#!/usr/bin/env python3
"""mkexedata.py IMAGE OUT - copy static data ranges of the original EXE into web/assets/exedata.bin.
IMAGE = re/unp/image.bin, the EXE's own image after UPX decompression (unpack_upx_pe.py; 0x400000-based). The ranges are the EXE's
initialised data (bitmaps, mesh stream, music data); nothing here is program state captured at run time.
Format: u32 count, count x (u32 address, u32 length), then the bytes of each range in order."""
import sys, struct
RANGES = [
    (0x411464, 0x3619, 'slot 11 mesh stream (3DS-like chunks, loader 0x407d80)'),
    (0x415430, 0x41b7c4 - 0x415430, 'slot 13: four 1-bit bitmaps (u16 w, u16 h, rows of w/8 bytes, MSB = left), blitted by 0x40c5b8'),
]
d = open(sys.argv[1], 'rb').read()
out = struct.pack('<I', len(RANGES)) + b''.join(struct.pack('<II', a, n) for a, n, _ in RANGES) + b''.join(d[a - 0x400000:a - 0x400000 + n] for a, n, _ in RANGES)
open(sys.argv[2], 'wb').write(out)
for a, n, w in RANGES: print(hex(a), n, w)
