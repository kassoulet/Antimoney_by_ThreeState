"""Whole-demo oracle: the original's own main loop (0x40c419..0x40cab9: script commands, all 25 slot callbacks, shared rand()) run under Unicorn from
snap12.pkl on a chosen picture clock.   ~/venv/bin/python oracle_run.py RATE out.bin rows.json masks.bin [last [dumpdir n1,n2,.. | +K (every Kth)]]
Picture n is drawn at clock 800 + floor(1000*n/RATE) ms (timeGetTime is whole ms), the tracker position is the last row of rows.json (ms, web/audio/music.js)
that has started at clock - 800; 0x40c282 returns that position - 1, as the original does. The demo is restarted from its state after all inits: every slot
switched off, one frame at the clock before picture 0 (the "disabled" branches store their start times), rand() at the init chain's end state, script index 0.
GDI text is blank in the emulator, so masks.bin (re/runcheck.mjs writes it) supplies synthetic text masks to both sides.
out.bin: one record per picture: u32 crc32(512x384 screen), u32 palette level, u32 rand() state, u32 script index."""
import sys,json,struct,zlib,os,bisect,time
from oc import *
RATE=int(sys.argv[1]);ROWS=json.load(open(sys.argv[3]));M=open(sys.argv[4],'rb').read()
LAST=int(sys.argv[5]) if len(sys.argv)>5 else 10**9
DD=sys.argv[6] if len(sys.argv)>6 else None;EV=int(sys.argv[7][1:]) if DD and sys.argv[7][0]=='+' else 0;DN=set(int(x) for x in sys.argv[7].split(',')) if DD and not EV else set()
tick=lambda n:800+n*1000//RATE
def pos(ms):
    i=max(0,bisect.bisect_right(ROWS,ms-800)-1);return max(0,((i>>6)<<8|(i&63))-1)
mu.mem_write(0x7f000680,H('8b442404 a3201000 7f c3'));wr(0x4100ac,0x7f000680)   # srand
# oc.py's malloc only grows and its free does nothing: the depth sort allocates a scratch buffer per picture, so give back the last block when it is freed
mu.mem_write(0x7f000700,H('a1001000 7f 8b4c2404 a3401000 7f 01c1 890d001000 7f c3'));mu.mem_write(0x7f000740,H('8b442404 3b05401000 7f 7505 a3001000 7f c3'))
wr(0x4100a4,0x7f000700);wr(0x410068,0x7f000740)
call(0x7f000340)   # x87 to single precision (the original asks DirectDraw for it: DDSCL_FPUSETUP in 0x813)
# masks: slot 4 (65536), slot 3 (3584*200), slot 16 (4096), slot 18 (3*0x14000), slot 23 (5*0x6000), slot 14 (0x30000)
o=0
def take(n):
    global o
    b=M[o:o+n];o+=n;assert len(b)==n;return b
mu.mem_write(rd(0x4273e0),take(65536));m3=take(3584*200);mu.mem_write(rd(0x427270),m3)
mu.mem_write(rd(0x427388),take(4096))
for a in (0x42b854,0x42b868,0x42b86c):mu.mem_write(rd(a),take(0x14000))
mu.mem_map(0x39000000,0x100000)
for j in range(5):
    a=0x39000000+0x10000*(j+1);mu.mem_write(a,take(0x6000));wr(0x42b890+4*j,a)
mu.mem_write(rd(0x42b9c0),take(0x30000))
mu.mem_map(0x3a000000,0x100000);mu.mem_write(0x3a000000,m3)
mu.mem_write(0x40bd64,b'\xc3')   # CreateFont wrapper; TextOut wrapper: only slot 3's command 8 calls it now, it puts the synthetic mask back
mu.mem_write(0x40bd9a,H('56 57 be0000003a 8b3d70724200 b900bc0200 f3a5 5f 5e c3'))
def loop(idx):
    bp=0x7f00f000;wr(bp-4,idx);mu.reg_write(UC_X86_REG_EBP,bp);mu.reg_write(UC_X86_REG_ESP,bp-0x10)
    try:mu.emu_start(0x40c419,0x40cab9)
    except UcError as e:print('ERR',e,hex(mu.reg_read(UC_X86_REG_EIP)));raise
    return rd(bp-4)
END=59   # last script entry (order 24): the frame before picture 0 must fire none of them
for k in range(1,25):
    c=rd(0x431840+12*k)
    if c:call(c,0,0)
wr(NOW,tick(-1));wr(TRK,0);loop(END);wr(0x427274,0);seed(s['seed'])   # [0x427274]: slot 3 was never off, so its clock starts with its first picture
idx=1;N=0   # entry 0 only holds the start position (0x40c3ec)

while tick(N)-800<ROWS[-1]:N+=1
N=min(N,LAST+1);out=open(sys.argv[2],'wb');T=time.time()
for n in range(N):
    if pos(tick(n))>=0x1b3c:print('the demo ends before picture',n);N=n;break   # 0x40c430: end of the main loop
    wr(NOW,tick(n));wr(TRK,pos(tick(n)));idx=loop(idx);scr=screen()
    out.write(struct.pack('<IIII',zlib.crc32(scr),rd(0x431964)&0xffffffff,rd(RS),idx))
    if n in DN or (EV and n%EV==0):open('%s/o%d.bin'%(DD,n),'wb').write(scr)
    if n%500==0:out.flush();print(n,'of',N,'clock',tick(n),'pos',hex(pos(tick(n))),'idx',idx,'heap',hex(rd(0x7f001000)),'%.0f s'%(time.time()-T),flush=True)
print('done',N,'pictures, %.0f s'%(time.time()-T))
