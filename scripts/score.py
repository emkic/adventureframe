"""Original Adventure Frame score. Run optionally with Python, NumPy, SciPy and FFmpeg.
All instruments and the stereo room are synthesized. No samples or network calls.
"""
from pathlib import Path
import subprocess
from functools import lru_cache
import numpy as np
from scipy import signal

OUT = Path(__file__).resolve().parent.parent / 'public' / 'audio'
OUT.mkdir(parents=True, exist_ok=True)
R = 32000
TAU = 2 * np.pi
rng = np.random.default_rng(9443)

def noise(t, low, high):
    s = signal.butter(2, [low,high], fs=R, btype='bandpass', output='sos')
    n = signal.sosfilt(s,rng.standard_normal(len(t)))
    return n / n.std()

@lru_cache(maxsize=128)
def sample(voice, key, duration):
    att, rel = dict(bow=(.76,1.6), bass=(.43,1.45), flute=(.12,.36),
                    horn=(.19,.65), choir=(1.23,2.3), short=(.045,.25),
                    harp=(.006,2.4), lute=(.003,.63), bell=(.005,3.8),
                    drum=(.004,.54), hit=(.001,.15), shaker=(.009,.10))[voice]
    t = np.arange(int((duration+rel)*R)) / R
    hz = 440 * 2**((key-69)/12)
    a = np.minimum(t/att,1)
    b = np.minimum(np.maximum((t-duration)/rel,0),1)
    env = np.sin(a*np.pi/2)**1.6 * np.cos(b*np.pi/2)**2
    y = np.zeros(len(t))
    if voice in ('bow','bass','choir','horn','short'):
        parts = dict(bow=[1,.45,.29,.21,.18,.14,.1,.058,.036,.033,.017],
                    bass=[.93,.75,.45,.29,.14,.15,.07,.05,.014],
                    choir=[1,.46,.10,.09,.03,.024],horn=[.8,.74,.51,.23,.13,.07,.04],
                    short=[.9,.84,.47,.32,.18,.11,.08,.07,.03])[voice]
        count = 5 if voice in ['bow','choir'] else 3
        for i in range(count):
            vib = np.sin(t*TAU*rng.uniform(4.2,5.5)+i) * .0004
            sway = np.sin(t*TAU*rng.uniform(.25,.74)+i) * .0011
            bend = .0016 if voice == 'horn' else .00045
            phase = TAU*hz*(t*(1+(i-count/2+.5)*.00175) + vib*.25 + sway + bend*np.exp(-12*t))
            for n,weight in enumerate(parts,1):
                if n*hz < 11000:
                    y += weight*np.sin(n*phase+rng.uniform(-.6,.6)+i*1.6)
        y /= np.sqrt(count)
        y *= .84 + .16*np.sin(t*4+1) if voice=='short' else .75+.25*np.sin(np.pi*t/(len(t)/R))
        y += noise(t,1800,5000)*.012
    elif voice in ('lute','harp','bell'):
        bright = voice=='lute'
        ratios = [1,2,3,4,5,6,7,9,11] if voice!='bell' else [1,2.003,2.995,4.23,5.42,6.78,9.52]
        weights = [1,.42,.28,.14,.09,.06,.035,.02,.01] if bright else [1,.34,.15,.07,.041,.035,.014,.015,.009]
        d = {'lute':2.45,'harp':1.08,'bell':.60}[voice]*(.6+hz/900)
        for n,weight in zip(ratios,weights):
            if n*hz > 11000: continue
            f = hz*n*(1+.000024*n*n)
            y += weight*np.exp(-d*t*(.9+n*.33))*(np.sin(TAU*f*t)+.5*np.sin(TAU*f*t*1.0014))
        y += (.23 if bright else .08)*noise(t,420,4800)*np.exp(-85*t)
    elif voice=='flute':
        vibrato = .00012*np.sin(30*t)*np.minimum(t/.5,1)
        p = TAU*hz*(t+vibrato+.00069*np.exp(-46*t))
        y = (np.sin(p)+.22*np.sin(2*p)+.15*np.sin(3*p)+.035*np.sin(4*p))*(.85+.12*np.sin(12*t))
        y += (.037+.14*np.exp(-15*t))*noise(t,1700,4800)
    elif voice=='drum':
        p = TAU*(hz*t-1.45*np.exp(-45*t))
        y = (np.sin(p)+.47*np.sin(1.52*p)+.24*np.sin(2.07*p))*np.exp(-5.2*t)
        y += .65*noise(t,75,420)*np.exp(-15*t)+.38*noise(t,410,4300)*np.exp(-40*t)
    elif voice=='hit':
        y = (np.sin(1400*t)+.8*noise(t,180,2800))*np.exp(-26*t)
    else:
        y = noise(t,3000,9300)*np.exp(-23*t)
    return (env*y).astype('f')

# Voicings, lowest first. Modal D minor, touches of Dorian and harmonic minor.
voicings = {
    'd':[38,45,53,57,64,65], 'b':[34,41,53,57,62,65],
    'f':[41,48,53,57,60,67], 'c':[36,43,52,55,62,64],
    'a':[33,40,48,55,60,64], 'g':[31,43,50,58,62,65],
    'G':[31,43,50,59,62,67], 'A':[33,40,52,57,61,64],
    'e':[40,47,55,59,62,67], 'D':[38,45,54,57,62,69],
    's':[38,45,50,55,60,62], 'x':[27,39,46,55,58,63],
    'h':[34,46,50,53,58,65], 'n':[33,45,52,55,57,64]
}
# (beat length, pitch). Zero is a breath.
air = [
 [(1,0),(1.5,69),(.5,72),(1,74)],[(2.5,77),(.5,76),(1,74)],
 [(1,72),(.5,69),(.5,67),(1,69),(1,65)],[(3,67),(1,0)],
 [(1.5,65),(.5,67),(1,69),(1,72)],[(2,67),(1,64),(1,67)],
 [(2.5,69),(.5,65),(1,62)],[(3,62),(1,0)]]
answer = [
 [(1,74),(1,77),(1.5,81),(.5,79)],[(2,77),(1,76),(1,74)],
 [(1,72),(1.5,77),(.5,76),(1,72)],[(2,74),(1,76),(1,79)],
 [(1.5,77),(.5,74),(1,72),(1,69)],[(1,67),(.5,69),(.5,67),(1,64),(1,60)],
 [(2,65),(1,64),(1,62)],[(3.5,62),(.5,0)]]
dance = [
 [(.5,62),(.5,65),(1,69),(.5,69),(.5,72)],[(1,74),(.5,77),(.5,74),(1,72)],
 [(.5,67),(.5,72),(.5,71),(.5,69),(1,67)],[(1,64),(.5,60),(.5,64),(.5,67),(.5,64)],
 [(1,65),(.5,69),(.5,72),(.5,74),(.5,72)],[(1,69),(.5,67),(.5,65),(1,64)],
 [(.5,62),(.5,60),(.5,57),(.5,60),(1,62)],[(2,62),(1,0)]]
jig = [
 [(1,74),(.5,77),(.5,76),(.5,74),(.5,72)],[(1,69),(1.5,74),(.5,77)],
 [(.5,76),(.5,74),(1,72),(1,69)],[(1,67),(1,72),(.5,74),(.5,76)],
 [(.5,77),(.5,74),(.5,72),(.5,69),(.5,67),(.5,65)],[(1,64),(.5,67),(.5,64),(.5,60),(.5,57)],
 [(.5,62),(.5,65),(.5,69),(.5,65),(1,62)],[(2.5,62),(.5,0)]]
battle = [[(2,50),(1,57),(1,62)],[(1.5,65),(.5,64),(2,62)],[(2,60),(1,55),(1,52)],[(3,57),(1,0)],
          [(1,58),(1,62),(2,65)],[(2,67),(1,65),(1,64)],[(1.5,62),(.5,60),(1,57),(1,53)],[(2,52),(1,49),(1,45)]]
def compose(song,title,bpm,bars,beats=4):
    print('Writing',title,flush=True)
    sec = 60/bpm
    size = int((len(bars)*beats*sec+4.5)*R)
    mix = np.zeros((size,2),dtype='f')
    def note(v,k,b,d,volume,pan=0):
        if not k:return
        y = sample(v,k,round(d*sec,3))
        i = max(0,round((b*sec+rng.normal(0,.011)+.045)*R))
        g = (rng.uniform(.9,1.1)*volume*.094)*np.sqrt([1-pan,1+pan])
        mix[i:i+len(y)] += y[:size-i,None]*g
    def line(v,phrase,vol,pan=0,transpose=0):
        t=base
        for d,p in phrase[bar%8]:
            if p:note(v,p+transpose,t,.89*d,vol,pan)
            t+=d
    for bar,s in enumerate(bars):
        base = bar*beats
        keys = voicings[s]
        root,fifth,third,u,v,w=keys
        section,step=divmod(bar,8)
        note('bass',root,base,beats-.15,.46 if song!=1 else .26,-.05)
        if song==0:
            for i,key in enumerate([fifth,third,u,v]):
                note('bow' if i<3 else 'choir',key,base+.07*i,beats-.07*i,
                     [.17,.25,.4,.32][section],[-.35,.42,-.27,.26][i])
            for i,index in enumerate(([1,2,3,4,5,4,3,2] if bar%2==0 else [1,3,2,4,3,5,4,3])):
                if section==2 and i%2:continue
                note('harp',keys[index],base+i/2,1.1,.46 if i%2==0 else .28,-.42+i*.09)
            if section>0:
                line('flute' if section!=2 else 'horn', answer if section==2 else air,.48,.13,-12 if section==2 else 0)
            if section==0 or section==3:line('bell',air,.19,-.28)
            if section==2:note('drum',38,base,1,.56)
        elif song==1:
            note('lute',root+12,base,1,.69,-.35)
            for i in [1,2]:
                for j,k in enumerate([third,u,v]):note('lute',k,base+i+j*.029,.54,.285,.27)
            if section in [1,2,3,4] or step>=4:
                note('drum',45,base,.74,.69)
                note('hit',49,base+2,.29,.3,.26)
                for i in [1,2,3,5]:note('shaker',69,base+.5*i,.2,.09,-.45)
            if section in [2,4]:
                note('bow',u,base,2.8,.29,.32)
                note('bow',fifth,base,2.8,.28,-.26)
            phrase = jig if section in [2,3,4] else dance
            line('flute' if section in [1,2,4] else 'harp',phrase,.55,-.11)
            if section in [1,3,4]:line('lute',phrase,.32,.35,-12)
        elif song==2:
            for i,key in enumerate([root+12,fifth,u,v]):
                note('choir' if i>1 else 'bow',key,base+.11*i,4.4,.28 if i<2 else .20,[-.37,.42,-.27,.26][i])
            if bar%2==0:
                note('drum',31,base,1,.57)
                note('drum',36,base+.37,1,.29)
            if section==1:
                for i in [0,.75,1.5,2.5,3.25]:note('short',fifth,base+i,.41,.23,-.18)
            for i,index in enumerate([4,3,1]):
                if rng.random()>.33: note('bell',keys[index]+(12 if i==0 else 0),base+1.25*i,1.75,.22,rng.uniform(-.6,.6))
            if bar%4==2:note('horn',root+12,base,5,.29,.16)
        elif song==3:
            for i,k in enumerate([fifth,third,u]): note('bow',k,base,3.75,.27,[-.38,.32,.54][i])
            if section in [1,2,4,5]:line('horn',battle,.71,.1)
            if section in [2,5]:line('bow',battle,.33,-.4,12)
            for i,index in enumerate([0,1,0,0,2,1,0,1]):
                if section==3 and i%3:continue
                note('short',keys[index],base+.5*i,.31,.62,-.2)
                if section!=0:note('short',keys[index]+12,base+.5*i,.31,.37,.36)
                if i%3==0:note('drum',35,base+i*.5,.81,1.12,-.08)
                if i in [2,5,7]:note('drum',46,base+i*.5,.42,.65,.30)
                if section in [1,2,4,5]:
                    note('shaker',53,base+i*.5,.1,.15,-.49)
                    if i==4 or (i==7 and bar%2):note('hit',52,base+i*.5,.26,.52,.27)
        else:
            for i,key in enumerate([fifth,third,u,v,w]):
                note('choir' if i>1 else 'bow',key,base+.04*i,4,.25 if i<4 else .13,[-.33,.4,-.23,.3,-.46][i])
            for i,index in enumerate([1,3,4,5,4,3]):
                note('harp',keys[index]+12,base+i*2/3,1.45,.26,.57-i*.22)
            if section!=1:line('bell',air if section==0 else answer,.24,.02)
            else:line('flute',answer,.36,.22)
    sample.cache_clear()
    # Soft early reflections and decorrelated stereo cathedral tail.
    mono=mix.mean(axis=1)
    for i in [0,1]:
        t=np.arange(3.5*R)/R
        h=rng.standard_normal(len(t)) * np.exp(-t*(3.2 if song==1 else 1.95))
        h=signal.sosfilt(signal.butter(2,[160,5300],fs=R,btype='bandpass',output='sos'),h)
        h[:1150]=0
        h*=.46/np.linalg.norm(h)
        for j,amp in [(1420,.16),(2780,.115),(4120,.08)]:h[j+270*i]=amp
        mix[:,i]+=signal.oaconvolve(mono,h.astype('f'))[:size]
    mix = signal.sosfilt(signal.butter(2,39,btype='highpass',fs=R,output='sos'),mix,axis=0)
    mix*=.113/np.sqrt(np.mean(mix**2))
    mix[-R*4:] *= np.linspace(1,0,R*4)[:,None]**2
    data=(np.tanh(mix*1.25)*.86).astype('<f4')
    print(f'{len(data)/R:.2f}s, peak {abs(data).max():.2f}',flush=True)
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','pipe:0',
                    '-metadata',f'title={title}','-metadata','artist=Adventure Frame','-c:a','libmp3lame','-b:a','80k',
                    str(OUT/f'{song}.mp3')],input=data.tobytes(),check=True)

compose(0,'Beyond the Vale',72,'dbfcfcdd'+'dbfcfcdd'+'bhfcbcad'+'dbfcfcdd')
compose(1,'Copper & Clover',108,('dfcCfCdd'.lower())*2+'dbfcfcdd'*3+'dfccfcdd',3)
compose(2,'Beneath the Hollow',55,'dssnxhgn'+'dsxggxAn'+'dsxhsndd')
compose(3,'The Iron March',132,'dbca'+'hg'+'dA'+('dbca'+'hg'+'dA')*5)
compose(4,'The Last Lantern',60,'dbfcfcdd'+'bhfcbcad'+'dbfcfcdd')
