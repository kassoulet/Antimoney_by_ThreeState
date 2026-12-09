"""oracle_randinit.py out.json - the rand()-built init data of the original, read from snap12.pkl (state at the first call of slot 12's frame callback,
all slot inits done, main thread only: H7NOINT). Plain pickle, no Unicorn needed: python3 -I oracle_randinit.py out.json.
Dumps the emulator's rand state (MSVCRT LCG, emu.py _rand), slot 4 particle table, slot 15 map, slot 16 srand seeds, slot 12 walker records,
slot 14 walker records (period, cur, prev as array/index), slot 24 grain texture (0x60000 bytes; GDI text blank in the emulator)."""
import sys,json,pickle,struct
d=pickle.load(open('snap12.pkl','rb'));M=[(a,b) for a,b in d['mem']]
def mem(a,n):
    for b,m in M:
        if b<=a and a+n<=b+len(m):return m[a-b:a-b+n]
    raise Exception(hex(a))
rd=lambda a:struct.unpack('<I',mem(a,4))[0]
out=dict(seed=d['seed'])
out['slot4']=mem(rd(0x4273c4),1024*24).hex()
out['slot15']=mem(rd(0x42f27c),65536).hex()
out['slot16']=[rd(0x427278+4*i) for i in range(64)]
out['slot12walk']=mem(0x42b470,0x2a0).hex()
bases=[rd(0x42b9c4+4*k) for k in range(5)];cnt=[rd(0x42b9ec+4*k) for k in range(5)]
def enc(p):
    for k,b in enumerate(bases):
        if b<=p<b+24*cnt[k]:return k*1024+(p-b)//24
    raise Exception(hex(p))
WK=rd(0x42b950);out['slot14']=[]
for w in range(300):
    a,b,c,p,per,ts,off=struct.unpack('<IIIIIII',mem(WK+0x1c*w,0x1c));out['slot14'].append([per,enc(c),enc(p)])
out['slot24']=mem(rd(0x42b77c),0x60000).hex()
json.dump(out,open(sys.argv[1],'w'))
print('seed',hex(d['seed']))
