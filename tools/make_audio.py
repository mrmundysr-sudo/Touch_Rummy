#!/usr/bin/env python3
"""Synthesises the Touch Rummy sound effects + music loop (no external samples needed).
Voices / win / loss / click / select are re-used from Touch One (see import step in README).
Run: python3 tools/make_audio.py  -> writes www/assets/default/audio/*.wav
"""
import numpy as np, wave, os, sys, shutil
OUT = os.path.join(os.path.dirname(__file__), '..', 'www', 'assets', 'default', 'audio')
os.makedirs(OUT, exist_ok=True)
SR = 44100
rng = np.random.default_rng(7)

def write(name, x, sr=SR, peak=0.9):
    x = np.asarray(x, dtype=np.float64)
    m = np.max(np.abs(x)) or 1
    x = x / m * peak
    y = (x * 32767).astype('<i2')
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())

def t(d, sr=SR): return np.arange(int(d * sr)) / sr
def env(n, a=0.005, r=0.05, sr=SR):
    e = np.ones(n); na = max(1, int(a * sr)); nr = max(1, int(r * sr))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def lp(x, k):  # simple one-pole lowpass, k in (0,1]
    y = np.zeros_like(x); a = 0.0
    for i, v in enumerate(x): a += k * (v - a); y[i] = a
    return y
def hp(x, k): return x - lp(x, k)
def tone(f, d, harm=(1, .5, .25, .12), decay=6.0):
    tt = t(d); y = sum(h * np.sin(2 * np.pi * f * (i + 1) * tt) for i, h in enumerate(harm))
    return y * np.exp(-decay * tt) * env(len(tt), 0.003, 0.03)

# card slide / draw: shaped noise swish
def swish(d=0.18, k0=0.05, k1=0.5):
    n = int(d * SR); x = rng.standard_normal(n); out = np.zeros(n); a = 0.0
    for i in range(n):
        k = k0 + (k1 - k0) * (i / n); a += k * (x[i] - a); out[i] = a
    out = hp(out, 0.02)
    return out * np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
write('card_draw', swish(0.17, 0.04, 0.55))
# card placed on pile: thump + snap
def place():
    n = int(0.16 * SR); tt = t(0.16)
    thump = np.sin(2 * np.pi * (150 - 60 * tt / 0.16) * tt) * np.exp(-28 * tt)
    snap = hp(rng.standard_normal(n), 0.2) * np.exp(-60 * tt) * 0.5
    return thump + snap
write('card_place', place())
# shuffle / deal: burst of swishes
def shuffle():
    x = np.zeros(int(0.9 * SR))
    for i in range(14):
        s = swish(0.07, 0.1, 0.6) * (0.5 + 0.5 * rng.random()); o = int(i * 0.055 * SR)
        x[o:o + len(s)] += s[:len(x) - o]
    return x
write('shuffle', shuffle())
write('deal', swish(0.1, 0.1, 0.7))
# meld chime: E5 then B5 (+shimmer)
def chime(freqs, gap=0.09, d=0.7):
    x = np.zeros(int((d + gap * len(freqs)) * SR))
    for i, f in enumerate(freqs):
        s = tone(f, d, decay=5.5); o = int(i * gap * SR); x[o:o + len(s)] += s
    return x
write('meld', chime([659.25, 987.77]))
write('layoff', chime([783.99], d=0.5))
write('ping', tone(880, 0.22, decay=14) )
write('error', (tone(150, 0.2, harm=(1, .6, .4), decay=10) + tone(142, 0.2, harm=(1, .6, .4), decay=10)))
# rummy fanfare: arpeggio + sparkle
def fanfare():
    notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0]
    x = np.zeros(int(2.4 * SR))
    for i, f in enumerate(notes):
        s = tone(f, 1.0, harm=(1, .45, .3, .15), decay=3.2); o = int(i * 0.1 * SR); x[o:o + len(s)] += s
    chord = tone(523.25, 1.6, decay=2.2) + tone(659.25, 1.6, decay=2.2) + tone(783.99, 1.6, decay=2.2) + tone(1046.5, 1.6, decay=2.2)
    o = int(0.62 * SR); n = min(len(chord), len(x) - o); x[o:o + n] += chord[:n] * 0.8
    return x
write('rummy', fanfare())
write('hint', chime([1046.5, 1318.5, 1568.0], gap=0.07, d=0.4))

# --- music: soft pad + pluck arpeggio loop, seamless ---
MS = 32000; bpm = 84; beat = 60 / bpm; bar = beat * 4; bars = 8
total = bar * bars; L = int(total * MS)
tail = int(3.0 * MS)
buf = np.zeros(L + tail)
def mt(d): return np.arange(int(d * MS)) / MS
def midi(n): return 440 * 2 ** ((n - 69) / 12)
chords = [(48, [60, 64, 67, 71]), (45, [57, 60, 64, 67]), (41, [57, 60, 65, 69]), (43, [59, 62, 67, 71])]  # Cmaj7 Am7 Fmaj7 G
def add(x, start):
    i = int(start * MS); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += x[:n]
for ci in range(4):
    root, notes = chords[ci]; start = ci * 2 * bar; dur = 2 * bar + 1.2
    tt = mt(dur)
    pad = np.zeros_like(tt)
    for nn in notes:
        for det in (-0.004, 0.0, 0.004):
            f = midi(nn - 12) * (1 + det)
            pad += np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * 2 * f * tt)
    e = np.minimum(1, tt / 1.2) * np.minimum(1, (dur - tt) / 1.2)
    add(pad * e * 0.045, start)
    bt = mt(dur); bass = np.sin(2 * np.pi * midi(root - 12) * bt) * np.exp(-0.9 * (bt % bar))
    add(bass * 0.18, start)
    # arpeggio plucks (8th notes)
    pat = [0, 1, 2, 3, 2, 1, 2, 3]
    for step in range(16):
        nn = notes[pat[step % 8]] + 12
        ptt = mt(1.4)
        pl = (np.sin(2 * np.pi * midi(nn) * ptt) + 0.3 * np.sin(2 * np.pi * 2 * midi(nn) * ptt)) * np.exp(-4.2 * ptt)
        vel = 0.55 if step % 4 == 0 else 0.35
        add(pl * vel * 0.12, start + step * beat / 2)
    # soft melody note on beat 1 of 2nd bar
    mn = notes[3] + 12 + (0 if ci % 2 == 0 else 5)
    ptt = mt(2.2); ml = np.sin(2 * np.pi * midi(mn) * ptt) * np.exp(-1.6 * ptt) * np.minimum(1, ptt / 0.05)
    add(ml * 0.07, start + bar)
# gentle echo
delay = int(beat * 0.75 * MS)
for k, g in enumerate([0.32, 0.18, 0.1], 1):
    buf[k * delay:] += buf[:len(buf) - k * delay] * g
# fold tail for seamless looping, then lowpass lightly
loop = buf[:L].copy(); loop[:tail] += buf[L:L + tail]
loop = lp(loop, 0.35)
fade = int(0.01 * MS); loop[:fade] *= np.linspace(0, 1, fade); loop[-fade:] *= np.linspace(1, 0, fade)
write('music_loop', loop, sr=MS, peak=0.8)

# copy reused Touch One sounds
SRC = sys.argv[1] if len(sys.argv) > 1 else None
if SRC:
    for n in ['sfx_click', 'sfx_select', 'sfx_win', 'sfx_loss', 'sfx_boy_yes', 'sfx_boy_ohno', 'sfx_girl_yes',
              'sfx_girl_ohno', 'sfx_dog_yes', 'sfx_dog_ohno', 'sfx_opp']:
        shutil.copy(os.path.join(SRC, n + '.wav'), os.path.join(OUT, n.replace('sfx_', '') + '.wav'))
print('done')
