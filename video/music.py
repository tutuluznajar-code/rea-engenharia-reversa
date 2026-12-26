"""music.py out.wav total cut1,cut2,...  original soundtrack, synthesised; soft whoosh at each section"""
import sys,wave,numpy as np
out,total,cuts=sys.argv[1],float(sys.argv[2]),[float(x) for x in sys.argv[3].split(',')]
sr=48000;N=int(total*sr);L=np.zeros(N+sr*4);R=L.copy();rng=np.random.default_rng(7);beat=60/100
def add(t,x,g=1,pan=0):
    i=int(t*sr)
    if i>=N:return
    x=x[:len(L)-i];L[i:i+len(x)]+=x*g*(1-max(0,pan));R[i:i+len(x)]+=x*g*(1+min(0,pan))
f=lambda m:440*2**((m-69)/12)
tt=lambda d:np.arange(int(d*sr))/sr
def pad(m,d):
    t=tt(d+.6);e=np.minimum(1,t/.35)*np.clip((d+.6-t)/.6,0,1)
    return sum(np.sin(2*np.pi*f(m)*(1+dt)*t)+.25*np.sin(4*np.pi*f(m)*(1+dt)*t) for dt in(-.0015,.0015))*e
def pluck(m):
    t=tt(1.2);return (np.sin(2*np.pi*f(m)*t)*np.exp(-t*5)+.35*np.sin(4*np.pi*f(m)*t)*np.exp(-t*9))*np.minimum(1,t/.004)
def bass(m,d):
    t=tt(d);return np.tanh(1.6*np.sin(2*np.pi*f(m)*t))*np.minimum(1,t/.01)*np.exp(-t*1.6)*np.clip((d-t)/.05,0,1)
t=tt(.35);kick=np.sin(2*np.pi*(48*t+7*(1-np.exp(-t*28))))*np.exp(-t*11)
t=tt(.06);hat=np.diff(rng.standard_normal(len(t)+1))*np.exp(-t*85)
t=tt(.2);snap=np.diff(rng.standard_normal(len(t)+1))*np.exp(-t*26)
ch=[([57,60,64,67],45),([53,57,60,64],41),([55,60,64,67],48),([55,59,62,67],43)]
bar=0
while bar*4*beat<total:
    t0=bar*4*beat;notes,b=ch[bar%4]
    for j,m in enumerate(notes):add(t0,pad(m,4*beat),.045,(j-1.5)*.3)
    if bar>=2:
        for q in(0,1.5,2.5):add(t0+q*beat,bass(b-12 if b>45 else b,beat*.9),.2)
        for q in range(4):add(t0+q*beat,kick,.42 if q in(0,2) else 0)
        for q in(1,3):add(t0+q*beat,snap,.05)
        for q in range(8):add(t0+q*beat/2,hat,.035 if q%2 else .018,.25)
    for q,k in enumerate([0,2,1,3,2,0,3,1]):
        if (q+bar)%5!=4:add(t0+q*beat/2,pluck(notes[k]+12),.075,.45 if q%2 else -.45)
    bar+=1
for c in cuts:
    x=rng.standard_normal(int(.55*sr));x=np.convolve(x,np.ones(14)/14,'same');u=np.linspace(0,1,len(x));add(max(0,c-.35),x*np.sin(np.pi*u)**2,.3)
x=np.stack([L,R],1)[:N];e=np.ones(N);n=int(2.5*sr);e[-n:]=np.linspace(1,0,n)**1.5;e[:2400]=np.linspace(0,1,2400);x=x*e[:,None]
x*=.8/np.abs(x).max()
with wave.open(out,'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype('<i2').tobytes())
