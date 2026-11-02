"""mix.py: chiptune score + chip foley + ElevenLabs voice → out/mix.wav (48 kHz stereo).
Reads events.json (exported by core/render/events.mjs) and voice/takeA.wav."""
import os, sys, json, numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.environ['LIB']
sys.path.insert(0, os.path.join(LIB, 'core/audio'))
import sfx
from sfx import SR, t_, env_exp, bp, lp, hp, noise, norm

E = json.load(open(os.path.join(HERE, 'events.json'))); DUR = E['dur']; EV = E['ev']
N = int(DUR * SR) + SR
music = np.zeros((N, 2)); fx = np.zeros((N, 2)); vo = np.zeros((N, 2))
rng = np.random.default_rng(7)

def put(bus, x, at, g=1.0, pan=0.0):
    s = int(round(at * SR)); x = np.asarray(x, float) * g
    if s >= N or s + len(x) <= 0: return
    if s < 0: x = x[-s:]; s = 0
    x = x[:N - s]; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    bus[s:s + len(x), 0] += x * l * 1.414; bus[s:s + len(x), 1] += x * r * 1.414

# ---------- chip voices ----------
def sq(f, d, duty=.5):
    n = int(round(d * SR)); f = np.full(n, f) if np.isscalar(f) else f[:n]
    ph = np.cumsum(f) / SR; return ((ph % 1) < duty).astype(float) * 2 - 1
def tri(f, d):
    n = int(round(d * SR)); ph = np.cumsum(np.full(n, f)) / SR
    return np.round((2 * np.abs(2 * (ph % 1) - 1) - 1) * 7) / 7
def adsr(d, a=.003, r=.04):
    tt = t_(d); return np.clip(np.minimum(tt / a, (d - tt) / r), 0, 1)
def crush(x, bits=6):
    q = 2 ** (bits - 1); return np.round(x * q) / q
def lfsr(d, short=False):
    n = int(round(d * SR)); step = 8 if short else 3; v = rng.choice([-1.0, 1.0], n // step + 1)
    return np.repeat(v, step)[:n]
def echo(x, taps=((.18, .32), (.27, .2), (.37, .12))):
    y = np.concatenate([x, np.zeros(int(.45 * SR))]); y2 = y.copy()
    for dt, g in taps: s = int(dt * SR); y2[s:] += lp(y[:-s] if s else y, 3000) * g
    return y2
def ov(*xs):
    n = max(len(x) for x in xs); y = np.zeros(n)
    for x in xs: y[:len(x)] += x
    return y
mid = lambda m: 440 * 2 ** ((m - 69) / 12)

# ---------- score ----------
BPM = 132; B = 60 / BPM
# chords as MIDI roots (A minor: Am F C G); quality minor/major
PROG = [(57, 'm'), (53, 'M'), (48, 'M'), (55, 'M')]
def chord(root, q): return [root, root + (3 if q == 'm' else 4), root + 7]

def groove(t0, t1, transpose=0, layers=('bass', 'arp', 'hat', 'kick', 'snare', 'lead'), gain=1.0, grid0=None):
    """Lay the band from t0 to t1 on a grid starting at grid0."""
    grid0 = t0 if grid0 is None else grid0
    k = int(np.ceil((t0 - grid0) / (B / 2)))
    while True:
        t = grid0 + k * B / 2
        if t >= t1: break
        beat = k // 2; bar = beat // 4; half = k % 2
        root, q = PROG[bar % 4]; root += transpose; ch = chord(root, q)
        if 'bass' in layers:
            n = root - 12 if (k % 4) != 3 else root - 5
            put(music, tri(mid(n), B / 2 * .9) * adsr(B / 2 * .9, .002, .03) * .32 * gain, t)
        if 'arp' in layers:
            for i in range(2):
                n = ch[(k * 2 + i) % 3] + 12 + (12 if (k * 2 + i) % 6 == 5 else 0)
                put(music, sq(mid(n), B / 4 * .8, .125) * adsr(B / 4 * .8) * .07 * gain, t + i * B / 4, pan=-.35)
        if 'hat' in layers:
            put(music, hp(lfsr(.03, True), 6000) * env_exp(.03, .008) * .10 * gain, t, pan=.3)
        if 'kick' in layers and half == 0 and beat % 2 == 0:
            d = .16; f = 110 * np.exp(-t_(d) * 28) + 45
            put(music, np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .07) * .55 * gain, t)
        if 'snare' in layers and half == 0 and beat % 2 == 1:
            put(music, crush(bp(lfsr(.14), 900, 6000) * env_exp(.14, .05), 5) * .22 * gain, t)
        if 'lead' in layers and half == 0 and beat % 4 in (0, 2, 3):
            # motif: chord tones climbing, answered on the 4th beat
            n = ch[[0, 1, 2, 1][beat % 4]] + 24 + (2 if beat % 8 == 7 else 0)
            put(music, echo(sq(mid(n), B * .55, .25) * adsr(B * .55, .004, .08) * .08 * gain), t, pan=.2)
        k += 1

G = {e['type']: e for e in EV}
grey = sorted(e['t'] for e in EV if e['type'] == 'bitdrop')
net = [e['t'] for e in EV if e['type'] == 'flood'][0]
press = [e['t'] for e in EV if e['type'] == 'item'][0]
# intro: bass + arp + hats under the question
groove(0.0, 3.6, layers=('bass', 'arp', 'hat'), gain=.8)
# answers: full groove
groove(3.6, grey[0], layers=('bass', 'arp', 'hat', 'kick', 'snare'), grid0=0.0)
# layer drop, one per palette step
groove(grey[0], grey[1], layers=('bass', 'hat', 'kick', 'snare'), grid0=0.0)
groove(grey[1], grey[2], layers=('bass',), grid0=0.0)
groove(grey[2], grey[3], layers=('bass',), gain=.5, grid0=0.0)
# silence from grey[3] to 12.2, then a tense low pulse into the kick
for i, t in enumerate(np.arange(12.2, net - .45, B)):
    put(music, sq(mid(33), .12, .5) * adsr(.12) * (.05 + .02 * i), t)
# flood: full band a tone up, with the lead
groove(net, press, transpose=2, grid0=net)
# end: band keeps going under the CTA, quieter; final tonic hit
groove(press, DUR - 1.2, transpose=2, layers=('bass', 'arp', 'hat', 'kick', 'snare'), gain=.75, grid0=net)
for n in (59, 62, 66, 71):
    put(music, echo(sq(mid(n), 1.0, .25) * adsr(1.0, .005, .5) * .07), DUR - 1.2)
put(music, tri(mid(47 - 12), 1.0) * adsr(1.0, .005, .5) * .3, DUR - 1.2)

# ---------- foley ----------
def S(e):
    k = e['type']
    if k == 'blip': return sq(1100 * (1 + .03 * rng.standard_normal()), .022, .25) * adsr(.022, .001, .01) * .05, 0
    if k == 'box': return np.concatenate([sq(880, .03, .25) * adsr(.03), sq(1320, .05, .25) * adsr(.05)]) * .09, 0
    if k == 'mosaic':
        d = .3; return crush(sq(np.linspace(1400, 300, int(d * SR)), d, .25) * adsr(d, .01, .08), 5) * .06, 0
    if k == 'crowdBed':
        d = e['t1'] - e['t']; x = bp(noise(d), 300, 2500) * (0.8 + 0.2 * np.sin(2 * np.pi * .3 * t_(d)))
        return norm(x) * .07 * adsr(d, .8, 1.0), 0
    if k == 'chant':
        d = e['t1'] - e['t']; tt = t_(d); x = bp(noise(d), 250, 1800)
        am = 0.35 + 0.65 * (np.sin(2 * np.pi * (BPM / 60) * tt) > 0)        # "MES-SI" on the beat
        return norm(x * am) * .16 * adsr(d, .2, .4), 0
    if k == 'murmur':
        d = e['t1'] - e['t']; return norm(bp(noise(d), 300, 1500)) * .06 * adsr(d, .2, .3), 0
    if k == 'cheer':
        d = e['t1'] - e['t']; return norm(bp(noise(d), 400, 3500)) * .14 * adsr(d, .05, .6), 0
    if k == 'roar':
        d = e['t1'] - e['t']; x = bp(noise(d), 300, 4500); return norm(x) * .24 * adsr(d, .03, 1.2), 0
    if k == 'pop': return sfx.pop(.6) * .3, 0
    if k in ('kickSoft', 'kick'):
        d = .09; x = ov(np.sin(2 * np.pi * np.cumsum(180 * np.exp(-t_(d) * 30) + 60) / SR) * env_exp(d, .03), hp(noise(d), 1500) * env_exp(d, .01) * .4)
        return x * (.25 if k == 'kickSoft' else .5), 0
    if k == 'netSoft': return lp(noise(.25), 2000) * env_exp(.25, .07) * .12, .2
    if k == 'net': return lp(noise(.4), 3000) * env_exp(.4, .1) * .3, .3
    if k == 'thud': return sfx.thump(.8, 55) * .5, 0
    if k == 'whoosh': return sfx.whoosh(.25, .5) * .35, .3
    if k == 'swish':
        d = .45; f = np.linspace(500, 2400, int(d * SR)); return ov(crush(sq(f, d, .125) * adsr(d, .01, .2), 5) * .07, sfx.whoosh(.4, .5) * .3), .4
    if k == 'jingle':
        n = e.get('n', 1); notes = [72, 76, 79, 84][:n + 1]; out = np.zeros(int(.8 * SR))
        for i, m in enumerate(notes): s = sq(mid(m), .1, .25) * adsr(.1, .002, .05); j = int(i * .07 * SR); out[j:j + len(s)] += s
        return echo(out) * .1, 0
    if k == 'bitdrop':
        i = e['k']; d = .22; f = np.linspace(700 - i * 120, 120 - i * 15, int(d * SR))
        return crush(sq(f, d, .5) * adsr(d, .002, .05), 6 - i) * .1, 0
    if k == 'heart': return sfx.heartbeat(e.get('v', 1)) * .7, 0
    if k == 'step': return crush(lp(noise(.06), 1500) * env_exp(.06, .012), 5) * .25, 0
    if k == 'flood':
        d = .7; f = np.linspace(200, 1600, int(d * SR)); return crush(sq(f, d, .25) * adsr(d, .01, .3), 6) * .05, 0
    if k == 'fanfare':
        out = np.zeros(int(1.6 * SR))
        for i, m in enumerate([71, 74, 78, 83, 83, 86]):
            dd = .5 if i == 5 else .12; s = sq(mid(m), dd, .25) * adsr(dd, .003, .1); j = int([0, .1, .2, .3, .45, .55][i] * SR); out[j:j + len(s)] += s
        return echo(out) * .11, 0
    if k == 'firework':
        d = .5; x = crush(hp(lfsr(d), 2000) * env_exp(d, .12) * (rng.random(int(d * SR)) > .7), 5)
        return ov(x * .12, sfx.pop(.4) * .15), e.get('p', 0)
    if k == 'fall':
        d = .6; f = np.linspace(1600, 300, int(d * SR)); return sq(f, d, .5) * adsr(d) * .05, 0
    if k == 'slam': return ov(sfx.thump(1, 48) * .7, crush(lp(noise(.5), 2500) * env_exp(.5, .12), 6) * .25), 0
    if k == 'slide': return sfx.whoosh(.22, .5) * .2, 0
    if k == 'cursor': return np.concatenate([sq(1320, .035) * adsr(.035), sq(1760, .07) * adsr(.07, .002, .05)]) * .09, 0
    if k == 'item':
        out = np.zeros(int(1.2 * SR))
        for i, m in enumerate([83, 86, 90, 95]): s = sq(mid(m), .14 if i < 3 else .5, .125) * adsr(.14 if i < 3 else .5, .003, .1); j = int(i * .09 * SR); out[j:j + len(s)] += s
        return echo(out) * .1, 0
    if k == 'tick': return sq(1046, .02) * adsr(.02, .001, .01) * .03, 0
    return None, 0

for e in EV:
    x, pan = S(e)
    if x is not None: put(fx, x, e['t'], 1.0, pan)

# ---------- voice ----------
VO_AT, VO_CUT, GAP = 0.3, 10.88, 0.9
v, sr = sf.read(os.path.join(HERE, 'voice/takeA.wav'))
if v.ndim > 1: v = v.mean(1)
assert sr == SR, sr
v = hp(v, 80)
v = sfx.compress(v / np.abs(v).max() * .9, thr=.22, ratio=3.5)
c = int(VO_CUT * SR); fade = int(.01 * SR)
a = v[:c].copy(); a[-fade:] *= np.linspace(1, 0, fade)
b = v[c:].copy(); b[:fade] *= np.linspace(0, 1, fade)
put(vo, a, VO_AT); put(vo, b, VO_CUT + VO_AT + GAP)

# ---------- duck + balance ----------
def rms(x): return np.sqrt(np.mean(x ** 2) + 1e-12)
env = np.abs(vo).max(1); win = int(.03 * SR)
env = np.convolve(env, np.ones(win) / win, 'same')
duck = np.where(env > .02, 1.0, 0.0)
# smooth: 60 ms attack, 350 ms release
sm = np.zeros_like(duck); a1, r1 = np.exp(-1 / (.06 * SR)), np.exp(-1 / (.35 * SR)); y = 0.0
for i, d in enumerate(duck): y = (a1 if d > y else r1) * y + (1 - (a1 if d > y else r1)) * d; sm[i] = y
gm = 10 ** (-8 * sm / 20); gf = 10 ** (-4 * sm / 20)
vr, mr = rms(vo[vo[:, 0] != 0]), rms(music)
music *= (vr / mr) * 10 ** (-12 / 20)
mixd = vo + music * gm[:, None] + fx * gf[:, None] * 1.6
mixd = mixd[:int(DUR * SR)]
mixd = mixd / np.abs(mixd).max() * .95
mixd = np.stack([sfx.compress(mixd[:, i], thr=.3, ratio=4, att=.001, rel=.12) for i in (0, 1)], 1)
mixd = mixd / np.abs(mixd).max() * .95
mixd = np.stack([sfx.limit(mixd[:, 0], .6), sfx.limit(mixd[:, 1], .6)], 1)
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out/mix.wav'), mixd, SR, subtype='PCM_24')
print('mix written', mixd.shape[0] / SR, 's')
