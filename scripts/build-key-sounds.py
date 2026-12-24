"""Makes src/ui/sound/creamy.flac out of a real recording: a Rainy 75, typed on by Techrul,
https://freesound.org/people/Techrul/sounds/815614/ (CC0). It takes the single presses and releases cut
from it, named key00-down.wav, key00-up.wav and so on.

  uv run --python 3.13 --no-project --with numpy --with scipy scripts/build-key-sounds.py <cuts> <out>
  ffmpeg -i <out>/sprite.wav -c:a flac -compression_level 12 src/ui/sound/creamy.flac

<out>/table.json is what stands in src/ui/sound/creamy-takes.ts, <out>/kin.json the KIN in it.
"""
import sys, json, numpy as np
from pathlib import Path
from scipy import signal
from scipy.io import wavfile
SRC=Path(sys.argv[1]); rate=48000; OUT=32000
def band(x,f,mode,order=2): return signal.sosfilt(signal.butter(order,f,mode,fs=rate,output="sos"),x)
def load(p):
    sr,x=wavfile.read(p); assert sr==rate and x.ndim==1; x=x.astype(float)
    # The same gentle treatment as in the film: no rumble, a little body, softer treble.
    x=band(x,62,"highpass"); x=x+.28*band(x,300,"lowpass",1); x=x-.42*band(x,3700,"highpass",1)
    a=abs(x[:int(.012*rate)]); on=int(np.argmax(a>=.25*a.max())); lead=int(.001*rate)
    x=np.pad(x,(lead,0))[on:]; x[:lead]*=np.linspace(0,1,lead)**2
    # Ends where it has faded, so nothing is cut and nothing is wasted.
    e=np.sqrt(np.convolve(x*x,np.ones(240)/240,"same")); keep=np.where(e>e.max()*.012)[0][-1]+240; x=x[:min(len(x),keep)]
    f=min(len(x),int(.008*rate)); x[-f:]*=np.linspace(1,0,f)**2
    return x
def loud(x): return np.hypot(np.linalg.norm(x),6.2*np.max(abs(x)))
groups={}
for kind,count in (("key",30),("space",16),("backspace",5)):
    groups[kind]=[(load(p),load(str(p).replace("-down","-up"))) for p in sorted(SRC.glob(kind+"??-down.wav"))][:count]
# The six space bars nearest to their own middle: takes with another key in them stand out.
m=[len(d) for d,_ in groups["space"]]; c=[loud(d) for d,_ in groups["space"]]; order=np.argsort([abs(l-np.median(m))/np.median(m)+abs(np.log(v/np.median(c))) for l,v in zip(m,c)])[:6]; groups["space"]=[groups["space"][i] for i in sorted(order)]
parts=[]; table={}; at=0; gap=int(.004*rate)
for kind,pairs in groups.items():
    table[kind]=[]
    for d,u in pairs:
        row=[]
        for x,level in ((d,1.0),(u,10**(-8.5/20))):
            y=x/loud(x)*level*3.0; parts+= [y,np.zeros(gap)]; row.append((at/rate,len(y)/rate)); at+=len(y)+gap
        table[kind].append(row)
y=np.concatenate(parts); print("peak",round(abs(y).max(),3),"seconds",round(len(y)/rate,2)); y*=.62/abs(y).max()
z=signal.resample_poly(y,OUT,rate); dither=(np.random.default_rng(1).random(len(z))-np.random.default_rng(2).random(len(z)))/32768
wavfile.write(sys.argv[2]+"/sprite.wav",OUT,np.clip(np.round((z+dither)*32767),-32768,32767).astype(np.int16))
json.dump({k:[[round(v*1e4)/1e4 for pair in row for v in pair] for row in rows] for k,rows in table.items()},open(sys.argv[2]+"/table.json","w"))
# The four presses that sound most like each press: near enough to be the same key, struck another time.
def colour(x):
    f=np.fft.rfftfreq(4096,1/rate); edges=np.geomspace(90,9000,25); out=[]
    for part in (x[:int(.012*rate)],x[int(.012*rate):int(.07*rate)]):
        p=abs(np.fft.rfft(part*np.hanning(len(part)*2)[len(part):],4096))**2
        out+=[10*np.log10(p[(f>=a)&(f<b)].sum()+1e-9*p.sum()) for a,b in zip(edges,edges[1:])]
    return np.array(out)
c=np.array([colour(d/loud(d)) for d,_ in groups["key"]]); far=np.sqrt(((c[:,None]-c[None])**2).mean(-1))
kin=[[int(j) for j in np.argsort(row)[1:5]] for row in far]
json.dump(kin,open(sys.argv[2]+"/kin.json","w"))
print("distance in dB: kin",round(np.mean([far[i][k] for i,k in enumerate(kin)]),2),"any two",round(far[np.triu_indices(30,1)].mean(),2))
for k,v in groups.items(): print(k,len(v),"press",round(np.median([len(d) for d,_ in v])/48),"ms release",round(np.median([len(u) for _,u in v])/48),"ms")
