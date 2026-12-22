"""Bake only Joseph Sardin's CC0 cat recordings (see CREDITS.md).

Usage: python3 tools/assets/voices.py folder-with-numbered-mp3s
Requires numpy, scipy, soundfile and ffmpeg. Files are named e.g. 0817.mp3.
The game ships neither speech synthesis nor text or phoneme tracks.
"""
import argparse
import json
import os
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import gaussian_filter1d

SR = 24000
ASSETS = Path(__file__).resolve().parents[2] / 'src/assets'
# Canonical ranges in the source recordings, in seconds. Keep the attack
# and trailing breath of each call. Never sample the reference videos.
CUTS = {
    'meow': [
        (98,.04,.83), (98,1,1.89), (98,2.06,2.82), (98,3.14,3.97),
        (494,), *[(n,) for n in range(1472,1482)], (1902,5,5.93),
    ],
    'kitten': [
        (372,.07,.6), (372,1.24,1.99), (372,2.38,3.64), (372,4.42,5.38),
        (372,6,6.6), (372,7.58,8.25), (372,9,9.62), (372,10.36,10.9),
        (390,0,.84), (390,1.45,2.11), (390,2.33,3.37), (390,5.76,6.42),
    ],
    'trill': [
        (1889,0,.58), (1889,1.19,2.89), (1890,0,2.19), (1891,0,1.68),
        (1892,0,2), (1893,0,2.21), (1894,0,.69), (1894,.8,1.79),
        (1895,0,1), (1896,.4,1.9), (1897,0,.74), (1897,1.34,2.99),
        (1898,0,1.55), (1899,), (1900,0,1.72), (1901,.6,2.18),
        (1901,3.76,5.55), (1901,6.48,8.35), (1902,0,1.56), (1902,2.73,4.31),
    ],
    'purr': [(981,4.21,5.55), (981,6.71,8.1), (981,12.7,14.28), (981,17.67,19.34)],
    'hiss': [(1881,), (1882,), (1883,), (1884,)],
    'growl': [
        (658,.03,2.08), (658,5.23,7.65), (658,8.57,9.95), (658,10.8,12.89),
        (658,14.52,16.09), (658,16.65,18.64), (658,20.29,22.19), (658,29.38,31.18),
        (1885,.04,1.7), (1886,1.2,2.85), (1887,.24,2.37), (1888,3.1,4.54),
    ],
    'yowl': [
        (817,2.68,5.27), (817,14.17,17.35), (817,25.58,29.2), (817,37,39.42),
        (817,41,44.47), (817,45,47.22), (817,51,53.47),
        (903,.04,1.58), (903,2.33,3.31), (903,10.21,12.61),
        (903,13.51,15.47), (903,16.6,17.65)
    ],
    'snarl': [(817,.048,1.094), (817,1.74,2.63), (903,6.61,7.55), (903,8.4,9.37)],
}
# From the same field recordings: a rising and falling yowl followed by
# nasal, increasingly short, mouth-closing pulses. Every source is a cat.
# Tuple = onset, end of sustained call, start of tail, end of tail, pulses.
ROLLS = [
    (2.73,3.65,3.94,4.52,4), (37,38.22,38.45,39.04,3),
    (14.29,15.68,16.08,16.66,4), (45.04,46.14,46.37,47.07,5),
    (30.7,32.04,32.2,32.87,4), (25.76,26.99,27.95,28.72,3),
    (41.15,42.3,43.33,44.07,5), (19.41,20.63,21,21.79,4),
    (51.16,51.78,51.81,52.46,5), (33.37,34.36,34.74,35.31,4),
    (22.29,23.31,23.44,24.08,3), (9.01,10.19,10.51,11.42,5),
]


def normalize(x):
    return x / max(1e-6, np.mean(x*x)**.5)


@lru_cache(None)
def animal(raw, idx):
    x, sr = sf.read(raw / f"{idx:04}.mp3", always_2d=True)
    y = signal.resample_poly(x.mean(axis=1), SR, sr)
    hp = 52 if idx == 981 else 95
    y = signal.sosfilt(signal.butter(2, hp, 'high', fs=SR, output='sos'), y)
    if idx == 817:
        # Estimate the steady outdoor noise between the two fights.
        f, t, z = signal.stft(y, SR, nperseg=960, noverlap=720)
        noise = np.median(abs(z[:, (t>6)&(t<8)]), axis=1)[:,None]
        mask = np.clip(1.2-2.5*noise/(abs(z)+1e-8),.05,1)
        y = signal.istft(z*gaussian_filter1d(mask,1.3,axis=1), SR,
                         nperseg=960, noverlap=720)[1]
    return y


def cut(raw, idx, start=0, end=None):
    x = animal(raw,idx)[round(start*SR):round(end*SR) if end else None]
    e = np.sqrt(np.maximum(0,gaussian_filter1d(x*x,61)))
    ok = np.flatnonzero(e > e.max()*.032)
    assert len(ok) and np.isfinite(x).all()
    return x[max(0,ok[0]-511):ok[-1]+910].copy()


def roll(raw, i, a, b, c, d, count):
    y = animal(raw,817)
    # A long, almost level cry sinks slowly. The mouth, not the pitch,
    # moves quickly at the end. Keep the underlying glottal pulses continuous.
    slow = [.79,.94,1,.98,.93,1.02,1,.95,.94,.99,1,.97][i]
    body = normalize(np.interp(np.arange(0,(b-a)*SR,slow)+a*SR,np.arange(len(y)),y))
    total = round((d-c)*SR)
    rising = i in (0,1,3,8,10)
    if rising:
        if i==0: count -= 1
        # A quick alternation between a nose-forward resonance and an
        # open jaw, including the little lift at each catch of breath.
        body = signal.sosfilt(signal.butter(1, 5500,fs=SR,output='sos'),body)
    tail = []
    span = np.arange(len(y))
    for j in range(count):
        n = int(SR*(.275-.015*j+.029*np.cos(i+2.57*j)))
        if rising:
            n = round(SR*(.399-.041*j+.072*np.sin(2.54*j+i)))
        u = np.arange(n)/n
        pos = (j/(count-1))*(total-n*1.08)+c*SR
        rate = (.923+.022*np.sin(i+j)-.018*j)*np.interp(u,[0,.35,.84,1],[1.01,1.04,.99,.96])
        if rising:
            rate=(1.079-.041*j+.089*np.cos(.5*i+2.035*j))*np.interp(u,[0,.17,.38,.55,.77,1],[.93,1.068,1.009,.922,.953,.871])
        idx = pos+rate.cumsum()
        chunk = normalize(np.interp(idx,span,y))
        # Emphasise the closed-mouth portion by briefly attenuating
        # the upper harmonics. Nothing except the meow is mixed in.
        closed = signal.sosfilt(signal.butter(2,780,fs=SR,output="sos"),chunk)
        closure = np.interp(u,[0,.24,.46,.62,.83,1],[.14,.06,.9,.58,.24,.88])
        if rising:
            closure = np.interp(u,[0,.15,.41,.56,.72,1],[.92,.18,.23,.96,.55,.21])
        chunk = chunk*(1-closure) + closed*closure
        if rising:
            chunk *= np.interp(u,[0,.14,.36,.58,.73,.84,.93,1],[0,.89,1,.86,.97,.68,.34,0])
        else:
            chunk *= np.interp(u,[0,.07,.26,.48,.64,.78,.94,1],[0,.68,1,.59,.73,.9,.45,0])
        if rising:
            nasal = signal.sosfilt(signal.butter(2,[490,940],btype='bandpass',fs=SR,output='sos'),chunk)
            open_mouth = signal.sosfilt(signal.butter(2,[1340,3000],btype='bandpass',fs=SR,output='sos'),chunk)
            chunk = normalize(.94*chunk+.45*nasal+.71*open_mouth)
            chunk *= np.interp(u,[0,.15,.38,.51,.66,.84,1],[.68,1.18,1,.77,.91,.81,.32])
        tail.append(chunk*((1-.083*j)*(.95+.22*np.sin(.66*i+1.79*j))))
    body[-round(SR*.034):] *= np.linspace(1,0,round(SR*.034))
    combined = body
    for piece in tail:
        k = round(.031*SR)
        combined = np.concatenate([combined[:-k],combined[-k:]+piece[:k],piece[k:]])
    combined[-round(.15*SR):] *= np.linspace(1,.1,round(.15*SR))
    return combined


def bake(raw):
    index, chunks = [], []
    # LAME delay plus synthesis delay at 24 kHz. Raw constant-sized MPEG-2
    # Layer III frames omit Xing trimming and never read a prior reservoir.
    total = 1105

    def add(group, source, x):
        nonlocal total
        total += 1536
        chunks.append(np.zeros(1536))
        fade = min(len(x)//4,round(.042*SR))
        level = .214 if group in ('snarl','hiss','kitten') else .287
        x = .86 * np.tanh(normalize(x) * level)
        x[:183] *= np.linspace(0,1,183)
        x[-fade:] *= np.linspace(1,0,fade)**2
        assert len(x)>SR*.12 and np.isfinite(x).all()
        chunks.append(x)
        env = np.sqrt(np.mean(np.pad(x,(0,(-len(x))%600)).reshape(-1,600)**2,axis=1))
        # 40 Hz amplitude trace drives the same mouth as the sound.
        strength = np.minimum(1, env/np.quantile(env,.96))**.64
        mouth = ''.join(format(int(round(y*15)), 'x') for y in strength)
        index.append([group,source,total,len(x),mouth])
        total += len(x)

    for group, intervals in CUTS.items():
        for span in intervals:
            add(group,span[0],cut(raw,*span))
    for i, parts in enumerate(ROLLS):
        add('roll',817,roll(raw,i,*parts))
    chunks.append(np.zeros(2600))
    subprocess.run([os.getenv('FFMPEG','ffmpeg'),'-loglevel','error','-f','f32le','-ar',str(SR),
        '-ac','1','-i','-','-c:a','libmp3lame','-b:a','48k','-map_metadata','-1',
        '-write_xing','0','-reservoir','0','-id3v2_version','0','-y',str(ASSETS/'voices.mp3')],input=np.concatenate(chunks).astype('<f4').tobytes(),check=True)
    header = '// Generated by tools/assets/voices.py. Group, recording, offset, length (24 kHz), jaw.\n'
    lines = [json.dumps(r,separators=(',',':')) for r in index]
    (ASSETS/'voices.js').write_text(header+'export default [\n  '+',\n  '.join(lines)+'\n];\n')
    print(f'{len(index)} cat calls, {total/SR:.2f}s including padding.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw',type=Path,help='Original CC0 recordings')
    bake(parser.parse_args().raw)
