"""oracle_synth.py K out.bin - runs the precalc's instrument synthesiser (0x40d500 -> 0x40d105) under Unicorn for the first K+1 parameter blocks
(rand() from state 1, like the real precalc: the raw samples draw none) and dumps, for block K, the oscillator buffer A (after the loop
0x40d14e..0x40d2e8, int32 per sample), the filter output B (before the memcpy at 0x40d3c0) and the final 8-bit output.
Needs ~/venv/bin/python (unicorn). Stubs from oc.py (snap12.pkl memory) plus operator new/delete, tan (fptan), pow (python math.pow, as emu.py), memcpy."""
import sys,struct,math
from oc import *
K=int(sys.argv[1])
BLOCKS=[(0x426a68,0x44),(0x426aac,0xb6),(0x426b62,0xb6),(0x426c18,0x94),(0x426cac,0x94),(0x426d40,0x7c),(0x426dbc,0x7c),(0x426e38,0x7c),(0x426eb4,0x7c),(0x426f30,0x74),(0x426fa4,0x84),(0x427028,0x3c)]
mu.mem_write(0x7f000700,H('d9f2ddd8c3'.replace(' ','')))                       # tan(x): fld qword [esp+4] is done by the caller's push? no: load it here
mu.mem_write(0x7f000700,H('dd442404 d9f2 ddd8 c3'.replace(' ','')))
mu.mem_write(0x7f000720,H('56 57 8b7c240c 8b742410 8b4c2414 f3a4 8b44240c 5f 5e c3'.replace(' ','')))   # memcpy
SCR=0x7f001100;mu.mem_write(0x7f000740,H('dd05')+struct.pack('<I',SCR)+b'\xc3')   # pow: result written by the hook, then fld qword
def powhook(uc,a,sz,_):
    sp=uc.reg_read(UC_X86_REG_ESP);x,y=struct.unpack('<dd',bytes(uc.mem_read(sp+4,16)));uc.mem_write(SCR,struct.pack('<d',math.pow(x,y)))
mu.hook_add(UC_HOOK_CODE,powhook,begin=0x7f000740,end=0x7f000740)
for a,v in ((0x4100d0,0x7f000400),(0x4100dc,0x7f000440),(0x4100c4,0x7f000700),(0x4100d8,0x7f000740),(0x4100b8,0x7f000720)):wr(a,v)
mu.mem_write(0x40cab9,b'\xc3')   # loading-screen frame after each sample: skipped
call(0x7f000340)   # x87 single precision, as in the reference run
seed(1)
BANK=0x32000000;mu.mem_map(BANK,0x400000);wr(0x431834,BANK);wr(0x432214,0)
cur=[-1];dump={}
def hA(uc,a,sz,_):
    if cur[0]==K:ebp=uc.reg_read(UC_X86_REG_EBP);n=struct.unpack('<I',bytes(uc.mem_read(ebp-0x18,4)))[0];dump['A']=bytes(uc.mem_read(rd(ebp-0xc),4*n))
def hB(uc,a,sz,_):
    if cur[0]==K:ebp=uc.reg_read(UC_X86_REG_EBP);n=struct.unpack('<I',bytes(uc.mem_read(ebp-0x18,4)))[0];dump['B']=bytes(uc.mem_read(rd(ebp-0x10),4*n))
mu.hook_add(UC_HOOK_CODE,hA,begin=0x40d2ee,end=0x40d2ee);mu.hook_add(UC_HOOK_CODE,hB,begin=0x40d3c0,end=0x40d3c0)
for k,(a,n) in enumerate(BLOCKS[:K+1]):
    cur[0]=k;start=rd(0x432214);call(0x40d500,a,n);end=rd(0x432214)
    print('block',k,hex(a),'samples',end-start,'rand state',hex(rd(RS)),flush=True)
out=dump['A']+dump['B']+bytes(mu.mem_read(BANK+start,end-start))
open(sys.argv[2],'wb').write(struct.pack('<I',end-start)+out)
