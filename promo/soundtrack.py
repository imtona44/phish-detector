# Writes soundtrack.wav: music and sound effects made from scratch, so there is nothing to license.
import wave
import numpy as np

SR, LEN = 48000, 27
rng = np.random.default_rng(4)
mix = np.zeros((SR * LEN, 2))
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)

def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR); sig = sig[: max(0, len(mix) - i)]
    mix[i:i + len(sig), 0] += sig * gain * np.sqrt((1 - pan) / 2)
    mix[i:i + len(sig), 1] += sig * gain * np.sqrt((1 + pan) / 2)

def t(d): return np.arange(int(d * SR)) / SR
def smooth(x, n): # moving average, twice: a gentle low-pass
    for _ in range(2):
        c = np.cumsum(np.pad(x, (n, 0))); x = (c[n:] - c[:-n]) / n
    return x

def pad(m, d):
    x = t(d); env = np.clip(x / 0.7, 0, 1) * np.clip((d - x) / 0.9, 0, 1)
    return env * sum(np.sin(2 * np.pi * hz(m) * k * det * x + p) / k ** 2 for k in (1, 2, 3) for det, p in ((0.998, 0), (1.002, 1.7)))
def pluck(m, d=1.1):
    x = t(d); return np.sin(2 * np.pi * hz(m) * x + 1.4 * np.exp(-x * 9) * np.sin(4 * np.pi * hz(m) * x)) * np.exp(-x * 4.5) * np.clip(x / 0.004, 0, 1)
def bass(m, d=0.55):
    x = t(d); return np.tanh(1.6 * np.sin(2 * np.pi * hz(m) * x)) * np.exp(-x * 4) * np.clip(x / 0.006, 0, 1)
def kick():
    x = t(0.35); return np.sin(2 * np.pi * (48 * x + 9 * (1 - np.exp(-x * 28)))) * np.exp(-x * 11)
def hat():
    x = t(0.06); n = rng.standard_normal(len(x)); return (n - smooth(n, 6)) * np.exp(-x * 70)
def whoosh(d, peak=0.55):
    x = t(d) / d; n = smooth(rng.standard_normal(len(x)), 14); env = np.where(x < peak, (x / peak) ** 2, ((1 - x) / (1 - peak)) ** 1.5); return n * env * 2.4
def pop(f0=420):
    x = t(0.13); return np.sin(2 * np.pi * (f0 * x + f0 * 2.2 * x ** 2 * 6)) * np.exp(-x * 32)
def thud():
    x = t(1.1); body = np.sin(2 * np.pi * (42 * x + 14 * (1 - np.exp(-x * 22)))) * np.exp(-x * 4.5); return body * 1.3 + smooth(rng.standard_normal(len(x)), 8) * np.exp(-x * 26) * 2.4

BEAT = 0.5  # 120 bpm
chords = [(50, (62, 66, 69, 73)), (47, (59, 62, 66, 69)), (43, (59, 62, 67, 69)), (45, (61, 64, 69, 71))]  # D, Bm, G, A
def music(a, b, drums, arp, gain=1.0):
    n = 0
    for k, at in enumerate(np.arange(a, b, 4 * BEAT)):
        root, notes = chords[k % 4]; d = min(4 * BEAT, b - at)
        for m in notes: add(pad(m, d + 0.7), at, 0.035 * gain, (m % 5 - 2) / 6)
        for s in range(int(round(d / (BEAT / 2)))):
            when = at + s * BEAT / 2
            if arp: add(pluck(notes[(s * 3) % 4] + (12 if s % 4 == 3 else 0)), when, 0.1 * gain, 0.45 * (-1) ** s)
            if drums and s % 2 == 0: add(kick(), when, 0.42 * gain)
            if drums and s % 2 == 1: add(hat(), when, 0.05 * gain, 0.2)
            if drums and s % 4 in (0, 3): add(bass(root - 12 if root > 47 else root), when, 0.17 * gain)

music(0, 5, False, True, 0.9)
music(5, 11, True, True, 0.8)
music(12.5, 22.5, True, True, 1.0)
add(whoosh(1.7), 2.45, 0.5)                      # the odd fish swims past
add(whoosh(0.8), 4.95, 0.35)
add(pop(), 5.55, 0.35, -0.2); add(pop(500), 5.8, 0.35, 0.2)
add(pluck(74), 7.9, 0.28); add(pluck(68), 8.02, 0.28)   # "that is a 1": two notes that don't agree
add(whoosh(0.7), 10.15, 0.25)
add(thud(), 11.9, 0.62)                          # stopped
for m in (62, 69, 74): add(pluck(m, 1.6), 12.35, 0.16)
add(whoosh(0.8), 15.95, 0.35)
for i in range(14): add(pop(700 + i * 40), 18.62 + 1.0 * (i / 14) ** 1.6, 0.09, rng.uniform(-0.5, 0.5))
add(whoosh(0.8), 22.5, 0.35)
add(pop(380), 22.98, 0.35)
for at, m, p in ((23.25, 69, -0.4), (23.45, 74, 0.4), (23.8, 78, 0.0)): add(pluck(m, 1.6), at, 0.24, p)  # three fish
for m in (38, 50, 57, 62, 66, 69, 74): add(pad(m, 3.0), 24.0, 0.05)
for i, m in enumerate((62, 66, 69, 74, 78, 81)): add(pluck(m, 2.2), 24.0 + i * 0.05, 0.13, i / 6 - 0.4)

wet = np.zeros_like(mix)                         # a little room
for d, g in ((0.031, 0.22), (0.047, 0.2), (0.071, 0.17), (0.113, 0.13), (0.167, 0.1), (0.241, 0.07)):
    n = int(d * SR); wet[n:, 0] += mix[:-n, 1] * g; wet[n:, 1] += mix[:-n, 0] * g
mix += wet
mix[-int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR))[:, None]
mix = np.tanh(mix / np.abs(mix).max() * 1.5); mix *= 0.84 / np.abs(mix).max()
with wave.open('soundtrack.wav', 'wb') as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((mix * 32767).astype('<i2').tobytes())
