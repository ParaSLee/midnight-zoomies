"""Bake original Mandarin performances and CC0 animal sounds into an offline bank.

Run with Python 3.12, the libraries in requirements-voices.txt and FFmpeg.
No model, network access or speech service is needed in either browser build.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess

import numpy as np
import parselmouth as pm
from parselmouth.praat import call
from scipy import signal
from scipy.ndimage import gaussian_filter1d
import soundfile as sf

SR = 24000
ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "src" / "assets"
FF = os.environ.get("FFMPEG", "ffmpeg")

# Each cat gets a separate Mandarin performance, including different speakers,
# vocal-tract lengths, registers, delivery speeds and amounts of chest noise.
# Voice order matches coats.js. The last two are idiosyncratic ad-libs.
ROLES = [
    (18, 1.26, 371, 1.01, .15, "我就摸一下", "爪借我用用"),
    (3, 1.31, 420, 1.07, .11, "有饭吗", "先吃饭再打"),
    (89, 1.28, 292, 1.04, .21, "我没毛啊", "耳朵收不回去"),
    (26, 1.32, 452, 1.09, .13, "卷起来了", "我横着走"),
    (69, 1.22, 262, .96, .24, "我隐身了", "等我洗个脸"),
    (35, 1.29, 402, 1.05, .16, "先动手的啊", "你碰我毛了"),
]

# name, subtitle, speaking rate, register, maximum length of the vocal.
# Long yowls are stretched without changing consonants. No captions are
# superimposed on unrelated animal calls.
LINES = [
    ("wu", "老吴！", 1.01, 1.0, .594),
    ("where", "老吴？", 1.09, 1.13, .575),
    ("long", "老——吴！", .74, .94, 1.19),
    ("twice", "老吴老吴！", 1.23, 1.02, .886),
    ("triple", "老吴老吴老吴！", 1.27, 1.12, 1.266),
    ("roar", "老吴！！", .89, 1.19, .742),
    ("quiet", "老吴…", .97, .83, .694),
    ("call", "老吴你过来！", 1.14, 1.06, 1.16),
    ("nei", "内个内个内个！", 1.48, 1.04, .925),
    ("what", "内个？", 1.16, 1.14, .598),
    ("pair", "内个内个！", 1.4, 1.06, .668),
    ("chatter", "内个内个内个内个！", 1.61, 1.13, 1.131),
    ("oh", "哟！内个内个！", 1.26, 1.02, 1.083),
    ("both", "老吴，内个！", 1.17, 1.04, 1.165),
    ("come", "你过来呀！", 1.12, 1.12, .953),
    ("stop", "别跑啊！", 1.16, 1.04, .811),
    ("whom", "谁叫我？", 1.08, .98, .82),
    ("mine", "这是我的！", 1.22, 1.08, .91),
    ("oops", "哎哟！", 1.13, 1.18, .54),
    ("why", "你干嘛！", 1.16, 1.1, .711),
    ("mad", "我生气了！", 1.21, 1.02, .92),
    ("back", "还你的！", 1.13, 1.03, .803),
    ("ready", "看我的！", 1.13, 1.09, .711),
    ("surrender", "不打了！", 1.13, .91, .88),
    ("again", "再来！", 1.07, 1.07, .681),
    ("whack", "吃我一招！", 1.22, 1.12, .932),
    ("peace", "击个掌吧！", 1.09, 1.13, .846),
    ("deal", "成交！", 1.12, 1.09, .618),
    ("wash", "先洗个脸！", 1.16, .91, .967),
    ("launch", "起飞！", .95, 1.11, .728),
    ("ouch", "我的尾巴！", 1.25, 1.12, .955),
    ("please", "放开我！", 1.13, .97, .765),
    ("hello", "哈基米！", 1.04, 1.13, .81),
    ("brawl", "别挤别挤！", 1.22, .94, .839),
    ("food", "开饭啦！", 1.06, 1.14, .881),
    ("wait", "等一下！", 1.09, 1.07, .824),
    ("fish", "小鱼干呢？", 1.19, .92, .994),
    ("nose", "闻一下嘛！", 1.12, .97, .967),
    ("boast", "就这？", .97, .89, .772),
    ("pardon", "对不起嘛！", 1.22, .95, .935),
    ("custom", "", 1.19, 1.05, 1.073),
    ("rare", "", 1.24, 1.02, 1.176),
]


def source(model):
    import sherpa_onnx as so
    k = so.OfflineTtsKokoroModelConfig(
        model=str(model / "model.onnx"), tokens=str(model / "tokens.txt"),
        voices=str(model / "voices.bin"), lexicon=str(model / "lexicon-zh.txt"),
        data_dir=str(model / "espeak-ng-data"), lang="zh")
    config = so.OfflineTtsModelConfig(kokoro=k, num_threads=4, provider="cpu")
    return so.OfflineTts(so.OfflineTtsConfig(model=config))


def delivery(script, key):
    # On very short prompts this checkpoint can trail into an extra syllable.
    # Give it a second clause, then cut at the silent break in the first.
    tail = key in {"wu", "where", "long", "roar", "quiet", "what", "oops",
                   "again", "launch", "deal", "boast"}
    script = script.replace("还你", "环你").replace("鱼干", "鱼甘")
    return (script.rstrip("！。？") + "，丝丝丝。" if tail else script), tail


def clause(x):
    # The unvoiced context starts with a high-frequency /s/. Locate its
    # leading edge in 5 ms bins instead of relying on a fixed voice speed.
    hi = signal.sosfilt(signal.butter(4, 5500, 'high', fs=SR, output='sos'), x)
    e = np.mean(hi[:len(hi)//120*120].reshape(-1, 120)**2, axis=1)
    e = gaussian_filter1d(e, 1.6)
    cut = round(len(e)*.58)
    ref = max(e[cut:])
    first = next((k for k in range(round(len(e)*.29),len(e)-7)
                  if e[k] > .048*ref and min(e[k:k+6])>.035*ref),cut)
    return x[:max(first-1,1)*120]


def render(model, cache):
    tts = None
    cache.mkdir(exist_ok=True, parents=True)
    for i, (sid, _, _, speed, _, a, b) in enumerate(ROLES):
        for key, caption, rate, _, _ in LINES:
            caption = caption or (a if key == "custom" else b) + "！"
            file = cache / f"{i}-{key}.wav"
            if file.is_file():
                continue
            if tts is None:
                tts = source(model)
            # Chinese punctuation in the menu is editorial. No dash in the
            # spoken string, otherwise some engines read out the punctuation.
            script = caption.replace("——", "").replace("…", "。").replace("！！", "！")
            text, cut = delivery(script, key)
            y = tts.generate(text, sid=sid, speed=speed * rate)
            assert y.sample_rate == SR and len(y.samples) > SR * .18, file
            samples = clause(np.array(y.samples)) if cut else y.samples
            sf.write(file, samples, SR, subtype="FLOAT")
        print("synthesised", i, flush=True)


def strip(x, threshold=.023):
    energy = np.sqrt(np.maximum(0, gaussian_filter1d(x * x, 61)))
    pos = np.flatnonzero(energy > energy.max() * threshold)
    assert len(pos) and np.isfinite(x).all()
    return x[max(0, pos[0] - 511):pos[-1] + 910]


def norm(x):
    return x / max(.00001, np.mean(x * x) ** .5)


def animal(path, idx, start=0, end=None):
    x, sr = sf.read(path / f"{idx:04}.mp3", always_2d=True)
    x = x[round(sr * start):round(sr * end) if end else None].mean(axis=1)
    y = signal.resample_poly(x, SR, sr)
    return signal.sosfilt(signal.butter(2, 102, "high", fs=SR, output="sos"), y)


def catvoice(x, i, key, register, limit, snarl):
    _, formant, hz, _, rough, *_ = ROLES[i]
    x = norm(strip(x))
    voice = pm.Sound(x, SR)
    # Pitch-synchronous overlap-add retains articulation. A small unsteady
    # glide and a growl following this performance's level give it a throat.
    pitch = voice.to_pitch(time_step=.006, pitch_floor=72, pitch_ceiling=481)
    median = call(pitch, "Get quantile", 0, 0, .5, "Hertz")
    if not np.isfinite(median):
        raise ValueError((i, key, 'unvoiced'))
    factor = min(limit * SR / len(x), 1.44 if key == "long" else 1.02)
    if key == "wu":
        factor = .59*SR/len(x)
    target = min(2.27 * median, hz * register)
    y = call([voice, pitch], "Change gender", formant, target, .9, factor).values[0]
    y = strip(y, .014)
    length = min(len(y), round(limit * SR))
    time = np.arange(length) / SR
    r = np.linspace(0, 1, length)
    pitch = np.interp(r, [0,.16,.35,.54,.6,.84,1], [-.12,.036,.07,-.04,.11,.05,-.2])
    if key == "where":
        pitch = .36*(r-.5)
    elif key == "quiet":
        pitch = .18*(.5-r)
    bend = pitch * (1 if key in ("long", "wu", "roar", "quiet", "where") else .27)
    drift = .000473 * np.sin(2*np.pi*(14+i)*time) + .000051*np.sin(2*np.pi*49*time)
    steps = np.cumsum(1 + bend)
    steps = (steps * ((len(y)-1)/steps[-1]) + drift*SR)
    y = norm(np.interp(steps, np.arange(len(y)), y))
    env = np.sqrt(gaussian_filter1d(y*y, 101))
    growl = norm(snarl[:len(y)]) * np.minimum(1.6, env)
    amount = 1.52 if key in ("roar", "long", "mad", "brawl", "ready", "wu", "twice", "triple") else .72
    return np.tanh((y + rough * amount * growl) * .367)

# Recordings are selected by listening, then cut at pauses. No two entries
# are pitch variants of the same take. All times refer to the source MP3.
NATURAL = [
    # soft
    (98, .04, .83, "喵~"), (98, 1, 1.89, "喵！"),
    (98, 2.06, 2.82, "喵？"), (98, 3.14, 3.97, "咪呜~"),
    (372, .07, .6, "咪！"), (372, 1.24, 1.99, "咪咪"),
    (390, 0, .84, "咪呜！"), (390, 1.45, 2.11, "咪？"),
    (390, 2.33, 3.37, "喵呜~"), (390, 5.76, 6.42, "咪~"),
    (494, 0, None, "咪嗷！"), (1902, 5, 5.88, "喵~"),
    # rough
    *[(1472+i, 0, None, t) for i,t in enumerate(
        ["呃啊~", "嗷啊~", "啊喵！", "喵啊~", "哇哦！", "喵嗷~",
         "咿呀！", "喵！", "咪嗷！", "喵？"])],
    (903, 6.67, 7.56, "嗷呜？"), (903, 8.45, 9.29, "嗷~"),
    # trills and chatter
    (1889, 0, .58, "咔咔"), (1889, 1.19, 2.89, "嘎嘎嗷~"),
    (1890, 0, 2.19, "咕噜嗷~"), (1891, 0, 1.68, "嘎嗷~"),
    (1892, 0, 2, "咕噜喵！"), (1893, 0, 2.21, "咕噜嗷呜~"),
    (1894, 0, .69, "咔咔！"), (1894, .8, 1.79, "咔咔咔~"),
    (1895, 0, 1., "咕噜？"), (1896, .4, 1.9, "咕噜喵~"),
    (1897, 0, .74, "嘎嘎嘎！"), (1897, 1.34, 2.99, "嗷呜~"),
    # alarm
    (1898, 0, 1.55, "咕噜喵呜"), (1899, 0, None, "咔咔咔！"),
    (1900, 0, 1.72, "咕噜噜嗷！"), (1901, .6, 2.18, "咕嗷~"),
    (1901, 3.76, 5.55, "咕呜~"), (1901, 6.48, 8.35, "嘎嗷！"),
    (1902, 0, 1.56, "嗷呜！"), (1902, 2.73, 4.31, "喵呜！"),
    (1881, 0, 1.1, "哈——"), (1882, 0, None, "哈！"),
    (1883, 0, None, "哈啊！"), (1884, 0, None, "哈嘶！"),
    # short hisses, growl and purring
    (658, 0, 1.29, "呜噜~"), (1885, .04, 1.7, "呜呜…"),
    (1886, 1.2, 2.85, "呜——"), (1888, 3.1, 4.54, "呜噜！"),
    (981, 4.21, 5.55, "呼噜…"), (981, 6.71, 8.1, "呼噜噜…"),
]


def bake(folder):
    raw = folder / "raw"
    takes = folder / "takes"
    cuts = folder / "cuts"
    cuts.mkdir(exist_ok=True)
    index, chunks = [], []
    total = 0

    def add(key, role, caption, x):
        nonlocal total
        # Leave a small guard between regions so codec filter tails cannot
        # spill into a neighbouring call on any of the supported decoders.
        total += 1536
        chunks.append(np.zeros(1536))
        fade = min(len(x)//4, round(.042*SR))
        x = .86 * np.tanh(norm(x) * .286)
        x[:183] *= np.linspace(0,1,183)
        x[-fade:] *= np.linspace(1,0,fade)**2
        assert len(x) > SR*.12 and np.isfinite(x).all()
        chunks.append(x)
        sf.write(cuts/f"{role}-{key}.wav", x, SR)
        # Jaw envelope sampled every 25 ms. Encode 16 levels in a nibble.
        env = np.sqrt(np.mean(np.pad(x,(0,(-len(x))%600)).reshape(-1,600)**2, axis=1))
        env = np.sqrt(np.minimum(1, env/np.quantile(env,.96)))
        mouth = "".join(format(int(round(y*15)), "x") for y in env)
        index.append([key,role,caption,total,len(x),mouth])
        total += len(x)

    for i, (*_, a,b) in enumerate(ROLES):
        growl = animal(raw,1887,.38+.287*i,3.71)
        for key, caption, _, reg, limit in LINES:
            caption = caption or (a if key == "custom" else b) + "！"
            x,sr = sf.read(takes/f"{i}-{key}.wav")
            assert sr==SR
            add(key,i,caption,catvoice(x,i,key,reg,limit,growl))
    for j, (id, start, end, caption) in enumerate(NATURAL):
        x = strip(animal(raw,id,start,end), .031)
        add("cat"+str(j),-1,caption,x)
    chunks.append(np.zeros(2600))
    subprocess.run([FF,"-loglevel","error","-f","f32le","-ar",str(SR),"-ac","1","-i","-",
                    "-c:a","libmp3lame","-b:a","48k","-map_metadata","-1","-y",str(ASSETS/"voices.mp3")],
                    input=np.concatenate(chunks).astype("<f4").tobytes(),check=True)
    header = "// Generated by tools/assets/voices.py. Offsets and lengths are 24 kHz samples.\n"
    lines = [json.dumps(r,ensure_ascii=False,separators=(",",":")) for r in index]
    (ASSETS/"voices.js").write_text(header+"export default [\n  "+",\n  ".join(lines)+"\n];\n")
    print(f"{len(index)} voices, {total/SR:.2f}s incl. padding. {len(NATURAL)} field recordings.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="contains raw/, and kokoro-multi-lang-v1_1/")
    args = parser.parse_args()
    render(args.folder / "kokoro-multi-lang-v1_1", args.folder / "takes")
    bake(args.folder)
