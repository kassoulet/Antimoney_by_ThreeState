"""oracle_bank.py out.bin - the music bank built by the synth precalc (0x40d640: MXM module copied from 0x41b810 + 6 upsampled raw samples
+ 11 synthesised instruments, 0x21e88e bytes at [0x431834]) and the rand() state, read from snap.pkl (state at CreateThread, after the precalc).
Plain pickle, no Unicorn: python3 -I oracle_bank.py out.bin. Prints the rand() state and the bank's write pointer [0x432214]."""
import sys,pickle,struct
d=pickle.load(open('snap.pkl','rb'));M=d['mem']
def mem(a,n):
    for b,m in M:
        if b<=a and a+n<=b+len(m):return m[a-b:a-b+n]
    raise Exception(hex(a))
rd=lambda a:struct.unpack('<I',mem(a,4))[0]
base=rd(0x431834);open(sys.argv[1],'wb').write(mem(base,0x21e88e))
print('bank',hex(base),'write ptr',hex(rd(0x432214)),'rand state',hex(d['seed']))
open(sys.argv[1]+'.tan','wb').write(mem(0x431a14,0x800))
