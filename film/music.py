# An original, calm bed for the film: marimba, pad and a soft beat. python music.py <seconds> <lift> <out.wav>
import sys, numpy as np, wave
SR = 48000; T = float(sys.argv[1]); lift = float(sys.argv[2]); n = int(T * SR); rng = np.random.default_rng(7)
L, R = np.zeros(n + SR * 4), np.zeros(n + SR * 4)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def put(t, x, g=1, pan=0):
    i = int(t * SR)
    if i >= n: return
    x = x[:len(L) - i]; L[i:i+len(x)] += x * g * (1 - pan) ; R[i:i+len(x)] += x * g * (1 + pan)
def marimba(m, d=1.1):
    t = np.arange(int(d * SR)) / SR; f = hz(m)
    return (np.sin(2*np.pi*f*t) * np.exp(-t*5) + .35*np.sin(2*np.pi*f*3.93*t) * np.exp(-t*16) + .1*np.sin(2*np.pi*f*9.2*t) * np.exp(-t*40)) * np.minimum(1, t*400)
def pad(m, d):
    t = np.arange(int(d * SR)) / SR; f = hz(m)
    x = sum(np.sin(2*np.pi*f*(1+c)*t + p) for c, p in ((-.002, 0), (.002, 1), (0, 2))) + .3*np.sin(4*np.pi*f*t)
    return x * np.minimum(1, t/.8) * np.minimum(1, (d-t)/.9)
def kick():
    t = np.arange(int(.35*SR))/SR; return np.sin(2*np.pi*(48*t + 5*(1-np.exp(-t*28)))) * np.exp(-t*11)
def shaker():
    x = rng.standard_normal(int(.07*SR)); x = np.diff(x, prepend=0); return x * np.exp(-np.arange(len(x))/SR*70)
beat = 60/104; bar = 4*beat
chords = [(48, [60,64,67,71]), (45, [57,60,64,67]), (41, [57,60,65,69]), (43, [59,62,67,69])]
pattern = [0,2,1,3,2,1,3,2]
b = 0
while b*bar < T:
    t0 = b*bar; bass, c = chords[b % 4]; full = t0 >= lift - .1
    for m in c[:3]: put(t0, pad(m, bar+.9), .028)
    for k, p in enumerate(pattern):
        if not full and k % 2 and b % 2 == 0: continue
        put(t0 + k*beat/2, marimba(c[p] + 12), .15 if k % 4 == 0 else .1, (-.25, .25)[k % 2])
    for k in (0, 2.5): put(t0 + k*beat, marimba(bass, 1.4), .24)
    if full or b >= 2:
        for k in (0, 2): put(t0 + k*beat, kick(), .3)
    if full:
        for k in range(8): put(t0 + k*beat/2, shaker(), .035 if k % 2 else .018, .2)
    b += 1
x = np.stack([L, R])[:, :n]; d = int(.29*SR)
for g in (.22, .09): x[:, d:] += g * x[::-1, :-d]
x *= np.minimum(1, np.arange(n)/SR/.4) * np.minimum(1, (n-np.arange(n))/SR/2.2)
x = np.tanh(x / np.abs(x).max() * 1.1) * .7
w = wave.open(sys.argv[3], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x.T*32767).astype('<i2').tobytes())
