"""Original score, effects and voice stems. Usage: python audio.py <vo folder> <sfx folder> (see README.md)"""
import sys,os,json,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
VO,FX=sys.argv[1:3]; P=os.path.dirname(os.path.abspath(__file__)); SR=48000; D=68; N=SR*D; R=np.random.default_rng(7)
def flt(x,f,k,o=2): return sosfilt(butter(o,np.array(f)/(SR/2),k,output='sos'),x,axis=0)
def T(d): return np.arange(int(d*SR))/SR
def add(b,x,t,g=1,p=0):
    i=int(t*SR); x=x[:max(0,N-i)]
    if x.ndim==1: x=np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1)*1.2
    b[i:i+len(x)]+=x*g
def st(): return np.zeros((N,2))
hz=lambda m:440*2**((m-69)/12)
def fade(x,a=.004,r=.03):
    n=int(a*SR);m=int(r*SR);x=x.copy();x[:n]*=np.linspace(0,1,n);x[-m:]*=np.linspace(1,0,m);return x
def piano(m,d,v=1):
    t=T(d+.9);f=hz(m);x=sum(a*np.sin(2*np.pi*f*k*(1+.0004*k*k)*t+k)*np.exp(-t*(1.5+.9*k)*(f/260)**.35) for k,a in zip(range(1,7),[1,.42,.2,.1,.05,.03]))
    x+=flt(R.normal(size=len(t)),900,'low')*np.exp(-t*70)*.25; r=np.clip((d+.7-t)/.6,0,1); return fade(x*r*v*.3,.003)
def bell(m,v=1,d=1.8):
    t=T(d);f=hz(m);return fade((np.sin(2*np.pi*f*t+1.1*np.exp(-t*6)*np.sin(2*np.pi*f*3.5*t))*np.exp(-t*3.2)+.3*np.sin(2*np.pi*f*4*t)*np.exp(-t*8))*v*.2,.002)
def bass(m,d,v=1): t=T(d);f=hz(m);x=np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)+.15*np.sin(6*np.pi*f*t);return fade(np.tanh(x*1.4)*np.exp(-t*1.1)*.34*v,.006,.05)
def pad(ms,d,cut=1500,v=1):
    t=T(d);o=np.zeros((len(t),2))
    for m in ms:
        for j,dt in enumerate((-.07,-.02,.03,.08)):
            f=hz(m+dt);ph=R.random();s=2*((f*t+ph)%1)-1;o[:,j%2]+=s
    o=flt(o,cut,'low',3)*.05*v;n=int(min(.5,d/3)*SR);o[:n]*=np.linspace(0,1,n)[:,None];o[-n:]*=np.linspace(1,0,n)[:,None];return o
def kick(v=1): t=T(.32);return fade(np.sin(2*np.pi*(48*t+ (150-48)/38*(1-np.exp(-38*t))))*np.exp(-t*11)*v*.75,.001)
def clap(v=1):
    t=T(.3);n=flt(R.normal(size=len(t)),[900,5200],'band');e=sum(np.where(t>=q,np.exp(-(t-q)*(60 if q<.02 else 20)),0) for q in(0,.01,.021));return n*e*.17*v
def sleigh(v=1): t=T(.2);n=flt(R.normal(size=len(t)),[5500,12000],'band');x=n*np.exp(-t*26)+sum(np.sin(2*np.pi*f*t)*np.exp(-t*30)*.12 for f in(5230,6410,7820));return fade(x*.13*v,.004)
mus=st();wet=st()
CH=[(50,[62,66,69,73]),(45,[61,64,69,71]),(47,[62,66,69,74]),(43,[59,62,67,69])]
MEL=[[(0,78),(1,76),(1.5,74),(3,73)],[(0,76),(.5,73),(1.5,71),(2.5,69)],[(0,74),(1,78),(2,81),(3,78)],[(0,79),(1.5,78),(2,76),(3,74)]]
MEL2=[[(0,81),(.5,78),(1.5,76),(2,78),(3,74)],[(0,76),(1,81),(2,80.0),(3,76)],[(0,83),(1,81),(1.5,78),(3,81)],[(0,79),(1,83),(2,81),(2.5,78),(3,76)]]
MEL2[1][2]=(2,81)
def bar(t0,i,L,mel=MEL,t1=1e9):
    b,c=CH[i%4]; ok=lambda t:t<t1-.02
    for k in range(8):
        t=t0+k*.25
        if 'arp' in L and ok(t): x=piano(c[[0,2,1,3,2,1,3,2][k]]+(12 if k%4==3 else 0),.3,.6*L['arp']);add(mus,x,t,1,-.3+.09*k);add(wet,x,t,.5)
        if 'sl' in L and ok(t): add(mus,sleigh((1 if k%2==0 else .55)*L['sl']),t,1,.4)
    for k in(0,2):
        t=t0+k*.5
        if 'ch' in L and ok(t):
            for j,m in enumerate(c): x=piano(m-(12 if j==0 else 0),.9,.62*L['ch']);add(mus,x,t+j*.008,1,-.25+.17*j);add(wet,x,t,.35)
    if 'ba' in L:
        for k,m,d in((0,b,.7),(1.5,b,.22),(2,b,.45),(3,b+7,.45)):
            if ok(t0+k*.5): add(mus,bass(m-12,d,L['ba']),t0+k*.5)
    if 'kk' in L:
        for k in(0,1.5,2,3.5) if L['kk']>.9 else(0,2):
            if ok(t0+k*.5): add(mus,kick(L['kk']),t0+k*.5)
    if 'cl' in L:
        for k in(1,3):
            if ok(t0+k*.5): x=clap(L['cl']);add(mus,x,t0+k*.5,1,.05);add(wet,x,t0+k*.5,.25)
    if 'pd' in L and ok(t0+.5): d=min(2.3,t1-t0);x=pad([m-12 for m in c]+c[:3],d,1300+1500*L['pd'],L['pd']);add(mus,x,t0);add(wet,x,t0,.4)
    if 'be' in L:
        for k,m in mel[i%4]:
            t=t0+k*.5
            if ok(t): x=bell(m,L['be']);add(mus,x,t,1,.2);add(wet,x,t,.7)
for i,t in enumerate((0,2)): bar(t,i,dict(ch=.8,sl=.7,kk=.7,ba=.7,be=.6,cl=.5),t1=4.75)
for i,t in enumerate((5,7)): bar(t,i+2,dict(be=.6,arp=.28),t1=9.5)
for k in range(3): add(mus,sleigh(.6+.2*k),10.5+k*.5); add(mus,kick(.6),10.5+k*.5); add(mus,piano([57,61,64][k],.4,.6),10.5+k*.5)
full=dict(ch=.85,arp=.35,ba=.9,kk=1,cl=.9,sl=1,be=.9,pd=.6)
for i,t in enumerate(range(12,28,2)):
    L=dict(full) if t<16 else dict(ch=.8,arp=.35,ba=.8,kk=.85,cl=.7,sl=.8,be=.8) if t<19 else dict(ch=.75,ba=.7,kk=.7,sl=.7,be=.7,arp=.3) if t<24 else dict(arp=.45,be=.35)
    bar(t,i,L,t1=25.0 if t==24 else 28.4)
bar(25,3,dict(arp=.4),t1=26)
x=piano(62,1.6,.7);add(mus,x,28.0);add(wet,x,28.0,.9)
add(mus,pad([50,57,62],3.2,900,.7),33.2)
t=T(1.1);r=flt(R.normal(size=len(t)),[600,7000],'band')*(t/1.1)**3*.12;add(mus,r,34.9);
big=dict(ch=1,arp=.4,ba=1.05,kk=1.08,cl=1.1,sl=1,be=1.1,pd=1)
for i,t in enumerate(range(36,48,2)): bar(t,i,big,MEL2,t1=46.0)
x=sum(piano(m,1.5,.7)for m in(50,62,66,69));add(mus,x,46.0);add(wet,x,46.0,.7)
x=pad([50,57,62,66,69],3.9,1500,1);add(mus,x,51.5);add(wet,x,51.5,.6)
for k,m in enumerate((74,78,81)): x=bell(m,.7);add(mus,x,51.5+k*.25);add(wet,x,51.5+k*.25,.7)
for i,t in enumerate((55.5,57.5,59.5)): bar(t,i,big if t<59 else dict(ch=.8,arp=.4,ba=.8,kk=.7,sl=.7,be=.9,pd=.8),MEL,t1=61)
x=bell(86,1.3,3);add(mus,x,61);add(wet,x,61,1.2)
bar(61,2,dict(arp=.45,pd=.7),t1=62.75);bar(62.5,3,dict(ch=.6,pd=.6),t1=64.4)
t=T(2.4);ir=np.stack([flt(R.normal(size=len(t)),6500,'low')*np.exp(-t*2.9)for _ in'ab'],1);ir/=np.sqrt((ir**2).sum(0));wet=np.stack([fftconvolve(wet[:,c],ir[:,c])[:N]for c in(0,1)],1)
mus=mus+wet*.55
def cut(b,t0,t1,r=.12):
    e=np.ones(N);a=int(t0*SR);n=int(r*SR);z=int(t1*SR);e[a:a+n]=np.linspace(1,0,n);e[a+n:z]=0;m=len(e[z:z+240]);e[z:z+240]=np.linspace(0,1,240)[:m];b*=e[:,None]
cut(mus,28.55,33.1,.5);cut(mus,46.98,51.45,.1);cut(mus,64.42,68,.06)
mus=flt(mus,32,'high')
# --- effects
fx=st();fw=st()
def load(n):
    f=f'{VO}/_{n}.wav';subprocess.run(['ffmpeg','-v','error','-y','-i',f'{FX}/{n}.mp3','-ar',str(SR),'-ac','1',f],check=True);x,_=sf.read(f);return x/abs(x).max()
C={n:load(n)for n in('notification','ping','pop','whoosh','whoosh-short','key-press','click-soft','impact-bass-1')}
def crunch(v=1): t=T(.15);n=flt(R.normal(size=len(t)),[700,5200],'band');g=(R.random(len(t))>.965)*1.0;g=fftconvolve(g,np.exp(-T(.004)*1400))[:len(t)];return fade(n*(.35+g)*np.sin(np.pi*np.clip(t/.15,0,1))**.7*.16*v,.003)
def thud(v=1): t=T(.12);return fade(np.sin(2*np.pi*95*t)*np.exp(-t*40)*.25*v,.001)
def drip(f=900,v=1): t=T(.13);return fade(np.sin(2*np.pi*(f*t+f*5*t*t))*np.exp(-t*34)*.22*v,.002)
def buzz(v=1): t=T(.42);return fade(np.tanh(3*np.sin(2*np.pi*165*t))*(.6+.4*np.sin(2*np.pi*31*t))*.1*v,.01,.04)
def boom(v=1): t=T(1.3);x=flt(R.normal(size=len(t)),420,'low')*np.exp(-t*5)*1.2;q=flt(R.normal(size=len(t)),[2500,8000],'band')*(R.random(len(t))>.985)*np.exp(-((t-.5)/.3)**2)*1.6;return fade((x+q)*.3*v,.002)
def wind(d,v=1,f=(250,1100)): t=T(d);n=np.stack([flt(R.normal(size=len(t)),f,'band')for _ in'ab'],1)*(.6+.4*np.sin(2*np.pi*.23*t+1))[:,None];m=int(.3*SR);n[:m]*=np.linspace(0,1,m)[:,None];n[-m:]*=np.linspace(1,0,m)[:,None];return n*.085*v
def dbell(f,v=1): t=T(2.2);return fade(sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*q)for k,a,q in((1,1,2.1),(2,.35,3),(2.76,.25,4.5),(5.4,.1,9)))*.26*v,.002)
add(fx,C['impact-bass-1'],0.02,.35);add(fx,thud(2.2),.03);add(fx,crunch(1.6),.05)
for k in range(1,9): add(fx,crunch(.9),k*.5)
for k,tt in enumerate((1.95,2.1,2.35,2.62)): add(fx,buzz(.75),tt,1,(-.6,.6,-.2,.3)[k])
for k in range(7): add(fx,C['pop'],1.95+k*.24+.1,.13,(-.6,.6,0,-.7,.7,.1,-.4)[k])
add(fx,C['pop'],6.2,.32)
for tt in(8.0,8.5,8.85,9.15,9.4): add(fx,drip(700+R.random()*500,.9),tt,1,R.random()-.5)
for tt in(10.2,10.7,11.1,11.6): add(fx,drip(800+R.random()*600,.5),tt,1,R.random()*1.4-.7)
walk=[(10.5,28.6,.8,0),(36,38,1,0),(38,40,1,1),(40,46.6,1,0),(55.5,60.5,1,0)]
for a,b,v,bus in walk:
    for k in range(int(round((b-a)*2))+1):
        tt=a+k*.5
        if tt<b-.01: add(fx,thud(1.1)if bus else crunch(v),tt,1,.08*(-1)**k); 
        if 12<=tt<19.5 or tt>=57: add(fx,crunch(.5),min(tt+.03,67),1,.4)
for a,b in((14.4,16.1),(18,19.2),(22.7,24.4),(26.6,28)):
    add(fx,C['pop'],a-.42,.2)
    for k in range(5): add(fx,drip(650+R.random()*700,.75),a+.25+(b-a-.2)*k/5+R.random()*.06,1,R.random()-.5)
for tt in(16.5,57,58.5): add(fx,C['whoosh-short'],tt-.18,.34)
add(fx,C['whoosh'],24.72,.42)
for tt in(19.5,19.9,20.6,21.4,22.1,22.8,23.4,24,24.5): add(fx,boom(.8),tt+.03,1,R.random()*1.2-.6);add(fw,boom(.4),tt+.05)
add(fx,wind(6.2,1),28.5);add(fx,buzz(1),29.62);add(fx,C['notification'],29.6,.2)
for k in range(13): add(fx,C['key-press'],30.3+k*1.2/13,.2*(.8+.4*R.random()))
for k in range(13): add(fx,C['key-press'],32.7+k*.95/13,.24*(.8+.4*R.random()))
for tt in(38,40,42,44): add(fx,C['whoosh-short'],tt-.12,.17)
t=T(2);add(fx,fade((np.sin(2*np.pi*52*t)+.5*np.sin(2*np.pi*104*t+np.sin(2*np.pi*7*t)))*.05,.05,.08),38)
add(fx,wind(2.1,2.4,(300,2400)),40)
for tt in(40.4,41.0,41.6):
    t=T(.7);add(fx,flt(R.normal(size=len(t)),[200,1800],'band')*np.exp(-((t-.3)/.13)**2)*.17,tt-.3)
for f,tt in((659.25,47.0),(523.25,47.45)): add(fx,dbell(f),tt);add(fw,dbell(f),tt,.5)
add(fx,wind(4.8,.75),47)
t=T(.35);add(fx,C['click-soft'],51.3,.5);add(fx,C['whoosh-short'],51.35,.35);add(fx,thud(2),51.75)
add(fx,C['pop'],61,.3)
for f,tt in((659.25,65.0),(523.25,65.45)): add(fx,dbell(f,1.15),tt);add(fw,dbell(f),tt,.5)
add(fx,wind(3.5,.8),64.5);add(fx,C['click-soft'],66.6,.8)
fx=fx+np.stack([fftconvolve(fw[:,c],ir[:,c])[:N]for c in(0,1)],1)*.6
# --- voice
V=json.load(open(P+'/vo.json'));vo=st();env=np.zeros(N)
for v in V:
    x,s=sf.read(f"{VO}/{v['f']}.wav");x=resample_poly(x,2,1);x=flt(x,85,'high');b=flt(x,[2500,6000],'band');x=x+b*.25
    x=np.tanh(x/np.sqrt((x[abs(x)>.02]**2).mean())*.17*1.7)/1.7
    if v.get('muffle'): x=flt(x,650,'low',3)*1.5
    v['d']=len(x)/SR;add(vo,x*1.45*v.get('g',1),v['t'],1/1.02/.8485*1.0*.72);i=int((v['t']-.08)*SR);env[max(0,i):i+int((v['d']+.2)*SR)]=1
json.dump(V,open(P+'/vo.json','w'),indent=1)
n=int(.12*SR);env=fftconvolve(env,np.ones(n)/n,'same')
mus*=(1-.56*np.clip(env,0,1))[:,None];fx*=(1-.3*np.clip(env,0,1))[:,None]
mus*=.5/np.percentile(abs(mus).max(1),99.5)*.62
stems={'voice':vo,'music':mus,'effects':fx*.8};mix=sum(stems.values());pk=abs(mix).max();print('mix peak',pk)
def lim(m): 
    from scipy.ndimage import maximum_filter1d,uniform_filter1d
    a=maximum_filter1d(abs(m).max(1),2*480+1);g=np.minimum(1,.84/np.maximum(a,1e-6));return uniform_filter1d(g,480)
import re
sf.write(VO+'/mix.wav',mix,SR,subtype='FLOAT');o=subprocess.run(['ffmpeg','-i',VO+'/mix.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr;I=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1]);g=10**((-14.6-I)/20);G=lim(mix*g)*g;print('lufs in',I,'gain',g)
for k,s in stems.items(): sf.write(f'{VO}/{k}.wav',s*G[:,None],SR,subtype='PCM_24');subprocess.run(['ffmpeg','-v','error','-y','-i',f'{VO}/{k}.wav','-c:a','aac','-b:a','256k',f'{P}/assets/audio/{k}.m4a'],check=True)
for a,b in((0,5),(12,16),(28.5,34),(36,46),(55.5,61)): q=lambda s:20*np.log10(np.sqrt(((s*G[:,None])[int(a*SR):int(b*SR)]**2).mean())+1e-9);print(a,b,{k:round(q(s),1)for k,s in stems.items()})
