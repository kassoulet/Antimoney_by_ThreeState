"""oracle_music.py SECONDS out.raw [ticks.json] - the original MXM player under Unicorn, from snap.pkl (state at CreateThread: bank built, player
initialised, not playing): play(order 0) (0x40eeb4, as main does via 0x40c2b2 with the timeline's first order), then the render routine 0x40e4f9 in
25 ms pieces (1102/1103 frames, like the ideal thread; the split does not change the output) and the s16 conversion of 0x40e000 (clamp +-0x7ef4).
Output: interleaved s16 stereo 44.1 kHz from the first played sample. Optional ticks.json: per tick (hook at 0x40ee14, after the row parse)
[order, row, tick, per channel [active, pos, vol16, pan, step, period29, vol22, flags]] for debugging the port.
Needs ~/venv/bin/python (unicorn)."""
import sys,struct,pickle,json
from unicorn import *; from unicorn.x86_const import *
SEC=float(sys.argv[1]);d=pickle.load(open('snap.pkl','rb'))
mu=Uc(UC_ARCH_X86,UC_MODE_32)
for a,b in d['mem']:
    mu.mem_map(a,(len(b)+0xfff)//0x1000*0x1000);mu.mem_write(a,b)
STK=0x6e000000;mu.mem_map(STK,0x10000);OUT=0x6e100000;mu.mem_map(OUT,0x10000);mu.mem_write(STK+0xf000,b'\xf4')
def call(addr,eax=0,edi=0):
    sp=STK+0xe000;mu.mem_write(sp,struct.pack('<I',STK+0xf000));mu.reg_write(UC_X86_REG_ESP,sp)
    mu.reg_write(UC_X86_REG_EAX,eax);mu.reg_write(UC_X86_REG_EDI,edi);mu.emu_start(addr,STK+0xf000)
EBP=struct.unpack('<I',bytes(mu.mem_read(0x4c2264,4)))[0]
TK=[]
if len(sys.argv)>3:
    def th(uc,a,sz,_):
        s=bytes(uc.mem_read(EBP,0x30));ch=[]
        for c in range(12):
            b=bytes(uc.mem_read(EBP+0x277b+0x100*c,0x80))
            ch.append([b[0],struct.unpack_from('<i',b,0x19)[0],struct.unpack_from('<H',b,0x16)[0],b[0x18],struct.unpack_from('<H',b,0x14)[0],struct.unpack_from('<i',b,0x29)[0],b[0x22],b[0xd]])
        TK.append([struct.unpack_from('<I',s,0x12)[0],struct.unpack_from('<I',s,6)[0],s[3],ch])
    mu.hook_add(UC_HOOK_CODE,th,begin=0x40eeb3,end=0x40eeb3)
call(0x40eeb4,0)
total=int(SEC*44100);done=0;k=0;pcm=bytearray()
while done<total:
    k+=1;n=min(int(k*25*44100/1000)-done,total-done)
    call(0x40e4f9,n,OUT);v=struct.unpack('<%di'%(2*n),bytes(mu.mem_read(OUT,8*n)))
    pcm+=struct.pack('<%dh'%(2*n),*[max(-0x7ef4,min(0x7ef4,x)) for x in v]);done+=n
open(sys.argv[2],'wb').write(pcm)
if TK:json.dump(TK,open(sys.argv[3],'w'))
print('frames',done,'ticks',len(TK))
