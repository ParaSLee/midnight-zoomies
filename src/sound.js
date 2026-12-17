import { coats } from './coats.js';
import { Foley } from './foley.js';
import { clamp, rng } from './math.js';
const note = (n) => 440 * 2 ** ((n - 69) / 12);
const exp = (p, v, t) => p.exponentialRampToValueAtTime(Math.max(0.0001, v), t);
export class Sound {
  constructor(settings) {
    this.s = settings;
    this.ctx = null;
    this.beat = 0;
    this.next = 0;
    this.mode = 'menu';
    this.paused = false;
    this.random = rng(17022);
    this.foot = 0;
  }
  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try {
        this.ctx = new Context();
      } catch {
        return;
      }
      const c = this.ctx;
      this.main = c.createGain();
      this.effects = c.createGain();
      this.music = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -15;
      comp.ratio.value = 5;
      this.effects.connect(this.main);
      this.foley = new Foley(c, this.effects);
      this.music.connect(this.main);
      this.main.connect(comp);
      comp.connect(c.destination);
      this.sample = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const a = this.sample.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = this.random() * 2 - 1;
      this.main.gain.value = 0.61;
      this.effects.gain.value = this.s.sound && !this.s.muted ? 0.85 : 0;
      this.music.gain.value = this.s.music && !this.s.muted ? 0.329 : 0;
      this.next = c.currentTime + 0.09;
    }
    if (['suspended', 'interrupted'].includes(this.ctx.state)) this.ctx.resume().catch(() => {});
  }
  levels() {
    if (!this.ctx) return;
    const c = this.ctx;
    this.effects.gain.setTargetAtTime(this.s.sound && !this.s.muted ? 0.85 : 0, c.currentTime, 0.027);
    this.music.gain.setTargetAtTime(
      !this.paused && this.s.music && !this.s.muted ? 0.329 : 0,
      c.currentTime,
      0.06
    );
  }
  tone(freq, dur, amp = 0.09, type = 'sine', when = 0, finish = freq, dest = this.effects) {
    if (!this.ctx || !dest || amp < 0.0001) return;
    const c = this.ctx,
      t = c.currentTime + Math.max(0, when),
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    exp(o.frequency, finish, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    exp(g.gain, amp, t + 0.005);
    exp(g.gain, 0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.01);
  }
  noise(freq, dur, amp = 0.1, q = 0.8, when = 0, finish = freq, dest = this.effects) {
    if (!this.ctx || !dest) return;
    const c = this.ctx,
      t = c.currentTime + Math.max(0, when),
      o = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    o.buffer = this.sample;
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    exp(f.frequency, finish, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    exp(g.gain, amp, t + Math.min(0.042, dur * 0.21));
    exp(g.gain, 0.0001, t + dur);
    o.connect(f);
    f.connect(g);
    g.connect(dest);
    o.start(t, this.random() * 0.6);
    o.stop(t + dur + 0.01);
  }
  // A voiced "ao" narrows into "wu". Two moving resonances give the
  // vowel change its character. Vary register and timing for each coat.
  yowl(id, volume, out, fast = false) {
    const c = this.ctx,
      t = c.currentTime;
    const pitch = coats[id].voice;
    const len = (fast ? 0.49 : 0.63) * (1.04 - (pitch - 0.82) * 0.19);
    const env = c.createGain(),
      osc = c.createOscillator(),
      amp = env.gain;
    osc.type = 'sawtooth';
    env.connect(out);
    for (const [f, stop, gain, q] of [
      [853, 436, 0.56, 4.2],
      [1674, 926, 0.25, 5.1],
      [2866, 1981, 0.071, 2.8],
    ]) {
      const formant = c.createBiquadFilter(),
        strength = c.createGain();
      formant.type = 'bandpass';
      formant.Q.value = q;
      formant.frequency.setValueAtTime(f * pitch, t);
      formant.frequency.linearRampToValueAtTime(f * 1.09 * pitch, t + len * 0.23);
      exp(formant.frequency, stop * pitch, t + len * 0.74);
      strength.gain.value = gain;
      osc.connect(formant);
      formant.connect(strength);
      strength.connect(env);
    }
    for (const [u, h, v] of [
      [0, 246, 0],
      [0.056, 321, 0.23],
      [0.164, 489, 0.54],
      [0.3, 524, 0.58],
      [0.43, 471, 0.37],
      [0.56, 415, 0.5],
      [0.69, 403, 0.45],
      [0.86, 347, 0.31],
      [1, 268, 0],
    ]) {
      osc.frequency.linearRampToValueAtTime(h * pitch, t + len * u);
      amp.linearRampToValueAtTime(v * volume, t + len * u);
    }
    const vib = c.createOscillator(),
      depth = c.createGain();
    vib.frequency.value = 23 + 5 * id;
    depth.gain.value = 10 * pitch;
    vib.connect(depth);
    depth.connect(osc.frequency);
    for (const node of [osc, vib]) {
      node.start(t);
      node.stop(t + len + 0.013);
    }
    this.noise(1642, len, 0.043 * volume, 1.4, 0, 664, out);
  }
  meow(id = 0, volume = 1, out = this.effects) {
    if (!this.ctx || !this.s.sound) return;
    if (!this.foley.failed) {
      const call = () =>
        this.foley.play(
          'call' + [0, 1, 2, 3, 3, 0][id],
          0.637 * volume,
          [0.875, 1.032, 0.741, 0.943, 0.716, 1.218][id] * this.random(0.974, 1.031),
          out
        );
      if (this.foley.buffer) call();
      else
        this.foley.ready.then(() => {
          if (!this.s.muted && !this.paused) call();
        });
      return;
    }
    const c = this.ctx,
      t = c.currentTime,
      pitch = coats[id].voice,
      len = [0.62, 0.48, 0.71, 0.57, 0.75, 0.513][id];
    const glide = [
      [0, 419],
      [0.11, 578],
      [0.27, 827],
      [0.4, 814],
      [0.62, 697],
      [0.81, 539],
      [1, 448],
    ];
    const amp = c.createGain(),
      gain = amp.gain;
    const bus = c.createGain();
    bus.gain.value = volume;
    amp.connect(bus);
    bus.connect(out);
    for (let [u, v] of [
      [0, 0],
      [0.11, 0.23],
      [0.29, 0.48],
      [0.51, 0.34],
      [0.84, 0.19],
      [1, 0],
    ])
      gain.linearRampToValueAtTime(v, t + u * len);
    for (let i = 1; i <= 6; i++) {
      const o = c.createOscillator(),
        g = c.createGain();
      g.gain.value = [0.62, 0.31, 0.212, 0.086, 0.067, 0.022][i - 1];
      o.type = 'sine';
      for (let [u, v] of glide) o.frequency.linearRampToValueAtTime(pitch * i * v, t + u * len);
      const vibr = c.createOscillator(),
        depth = c.createGain();
      vibr.frequency.value = 19;
      depth.gain.value = 7 * i;
      vibr.connect(depth);
      depth.connect(o.frequency);
      vibr.start(t);
      vibr.stop(t + len);
      o.connect(g);
      g.connect(amp);
      o.start(t);
      o.stop(t + len + 0.01);
    }
    this.noise(1330, 0.21, 0.079, 1.2);
    this.noise(720, 0.17, 0.05, 3, len * 0.75);
  }
  chime(sequence, amp = 0.13, delay = 0.104) {
    sequence.forEach((value, i) => {
      if (!value) return;
      this.tone(note(value), 0.46, amp, 'sine', i * delay);
      this.tone(note(value + 12), 0.235, amp * 0.31, 'sine', i * delay);
    });
  }
  event(e) {
    const c = this.ctx;
    if (!c || !this.s.sound || this.s.muted) return;
    const f = this.foley;
    const { out, volume } = f.position(e.prop || e.p);
    const random = this.random;
    if (volume < 0.045 && (e.prop || e.p)) return;
    switch (e.type) {
      case 'click':
        this.tone(480, 0.081, 0.13, 'sine', 0, 694);
        this.tone(1194, 0.071, 0.066, 'triangle', 0.053);
        break;
      case 'select':
        this.chime([69 + e.id * 2, 76 + e.id * 2], 0.091, 0.067);
        break;
      case 'count':
        if (e.digit) this.tone(520, 0.215, 0.22, 'triangle');
        break;
      case 'go':
        this.chime([76, 79, 83], 0.22, 0.065);
        this.noise(636, 0.39, 0.16, 0.42, 0, 2310);
        if (!f.play('chirrup', 0.454, 1.41)) this.meow(e.skin || 0);
        break;
      case 'answer':
        this.yowl(e.skin, 0.665 * volume, out, f.game?.mode === 'race');
        f.play('call' + [2, 0, 3, 1, 2, 1][e.skin], 0.234 * volume, coats[e.skin].voice * 1.04, out);
        break;
      case 'meow':
        this.meow(e.skin, volume, out);
        if (e.challenge) this.yowl(e.skin, 0.49 * volume, out);
        break;
      case 'huff':
        this.noise(6791, 0.194, 0.212 * volume, 1.71, 0, 2846, out);
        this.noise(3940, 0.217, 0.161 * volume, 1.85, 0.063, 5323, out);
        break;
      case 'chew':
        for (let i = 0; i < 4; i++) {
          const delay = i * (f.game?.mode === 'race' ? 0.111 : 0.15);
          this.tone((388 - 17 * i) * coats[e.skin].voice, 0.082, volume * 0.082, 'triangle', delay, 248, out);
          this.noise(1296, 0.056, volume * 0.113, 2.7, delay + 0.035, 592, out);
        }
        break;
      case 'clap':
        this.noise(2260, 0.107, volume * 0.486, 1.34, 0, 558, out);
        this.tone(871, 0.132, volume * 0.16, 'triangle', 0.014, 986, out);
        this.tone(1306, 0.167, volume * 0.147, 'triangle', 0.078, 1522, out);
        break;
      case 'slap':
        this.noise(1831, 0.097, volume * 0.47, 1.17, 0, 611, out);
        this.tone(346, 0.123, volume * 0.28, 'sine', 0.001, 91, out);
        this.tone(531 * coats[e.skin].voice, 0.164, volume * 0.171, 'triangle', 0.045, 863, out);
        break;
      case 'stamp':
        for (const delay of [0, 0.037]) {
          this.noise(619, 0.143, volume * 0.275, 1.6, delay, 231, out);
          this.tone(139, 0.129, volume * 0.217, 'sine', delay, 62, out);
        }
        break;
      case 'spring':
        this.tone(172, 0.219, volume * 0.173, 'triangle', 0, 602, out);
        break;
      case 'touch':
        if (e.soft) this.tone(141, 0.417, 0.084 * volume, 'triangle', 0, 81, out);
        else this.meow(e.skin, 0.754 * volume, out);
        break;
      case 'groom':
        this.noise(974, 0.108, 0.109 * volume, 2.21, 0, 1934, out);
        this.noise(994, 0.143, 0.128 * volume, 2.47, 0.231, 1607, out);
        break;
      case 'jump':
        this.noise(495, 0.193, 0.154, 0.69, 0, 2514);
        this.tone(168, 0.093, 0.089, 'sine', 0.01, 97);
        break;
      case 'land': {
        const soft = e.surface === 'cloth' || e.surface === 'straw';
        this.noise(soft ? 214 : 359, 0.168, e.hard ? 0.41 : 0.23, 0.752);
        this.tone(soft ? 126 : 166, 0.148, 0.214, 'sine', 0, 61);
        if (!soft) this.noise(1433, 0.052, 0.156, 0.7, 0.034);
        break;
      }
      case 'step': {
        const speed = clamp(e.speed / 3.42);
        const weight = (e.me ? 1 : 0.383) * volume * (e.rear ? 0.858 : 1) * (0.279 + 0.721 * speed);
        if (weight < 0.058) break;
        const frequency = { cloth: 435, straw: 1170, wood: 814, stone: 1771, deck: 1281 }[e.surface] || 866;
        this.noise(frequency * random(0.832, 1.22), 0.066, 0.156 * weight, 0.79, 0, frequency * 0.617, out);
        if (e.me || weight > 0.225)
          this.tone(random(154, 221), 0.068, 0.092 * weight, 'sine', 0.003, 83, out);
        if (e.me && e.speed > 1.8 && e.surface !== 'cloth') {
          this.noise(random(1862, 3380), 0.032, 0.074 * weight, 1.17, 0.027, 1423, out);
        }
        break;
      }
      case 'shoe': {
        const soft = e.surface === 'cloth' || e.surface === 'straw';
        const amount = volume * (soft ? 0.36 : 0.686) * clamp(e.speed * 0.535, 0.49, 1.136);
        const step = 'step' + (this.foot++ % 4);
        if (!f.play(step, amount, random(0.936, 1.03), out))
          this.noise(212, 0.171, amount, 0.817, 0, 132, out);
        if (!soft)
          this.noise(e.surface === 'stone' ? 1511 : 1137, 0.095, amount * 0.224, 1.14, 0.067, 781, out);
        break;
      }
      case 'fish':
        this.chime([85, 92], 0.052, 0.057);
        break;
      case 'hit':
        this.tone(149, 0.29, 0.31, 'triangle', 0, 49);
        this.noise(412, 0.213, 0.29, 1.01);
        break;
      case 'hiss':
        this.noise(5500, 0.37, 0.12, 3, 0, 2150);
        break;
      case 'swipe':
        this.noise(1649, 0.19, 0.211 * volume, 0.71, 0, 310, out);
        break;
      case 'brush':
        this.noise(591, 0.126, 0.212 * e.strength, 1.15);
        this.tone(122, 0.085, 0.123 * e.strength, 'sine', 0, 63);
        break;
      case 'clink': {
        const k = e.prop.kind;
        const force = e.strength * volume;
        if (force < 0.042) break;
        if (k === 'tin' && f.play('tin', force * 0.536, random(1.11, 1.36), out)) break;
        if (k === 'ball' || k === 'football' || k === 'apple') {
          this.tone(k === 'apple' ? 255 : 127, 0.132, 0.33 * force, 'sine', 0, 63, out);
          this.noise(k === 'apple' ? 713 : 297, 0.085, 0.42 * force, 0.877, 0, 192, out);
        } else if (k === 'radio' || k === 'basket' || k === 'pencils') {
          this.noise(671, 0.159, 0.318 * force, 0.821, 0, 307, out);
          this.tone(177, 0.131, 0.291 * force, 'triangle', 0, 112, out);
        } else {
          this.tone(1196, 0.192, 0.168 * force, 'sine', 0, 1196, out);
          this.tone(1807, 0.109, 0.071 * force, 'sine', 0.011, 1807, out);
          this.noise(692, 0.073, 0.211 * force, 0.93, 0, 569, out);
        }
        break;
      }
      case 'spill':
        if (e.prop.kind === 'pencils') {
          for (let i = 0; i < 7; i++) {
            const t = random(0.06, 0.41),
              pitch = random(694, 1534);
            this.tone(pitch, 0.077, 0.105 * volume, 'triangle', t, pitch * 0.77, out);
            this.noise(1672, 0.076, 0.086 * volume, 1.16, t, 1052, out);
          }
        } else {
          this.noise(997, 0.31, 0.134 * volume, 1.54, 0, 2391, out);
          for (let i = 0; i < 5; i++)
            this.tone(398 + i * 149, 0.066, 0.057 * volume, 'sine', 0.053 * i, 317 + i * 271, out);
        }
        break;
      case 'break': {
        const kind = e.prop.kind;
        const intensity = volume * (e.me ? 1 : 0.623);
        if (kind === 'tin' && f.play('tin', intensity * 0.473, 1.281, out)) break;
        this.noise(kind === 'tissue' ? 2731 : 517, 0.116, intensity * 0.233, 1.38, 0, 311, out);
        this.tone(kind === 'ball' ? 171 : 133, 0.128, intensity * 0.193, 'sine', 0, 62, out);
        break;
      }
      case 'scatter': {
        const amp = volume * (e.prop.owner === 0 ? 0.735 : 0.472);
        const paper = e.prop.kind === 'tissue';
        if (!paper && f.play('ceramic' + (e.prop.id % 2), amp, random(0.884, 1.23), out)) break;
        this.noise(paper ? 3178 : 1078, 0.41, amp * 0.412, 0.65, 0, 3200, out);
        this.tone(136, 0.19, amp * 0.412, 'sine', 0, 52, out);
        for (let i = 0; i < (paper ? 4 : 7); i++) {
          const t = i ** 1.31 * 0.019,
            h = random(714, 2711);
          if (!paper) this.tone(h, 0.24, amp * 0.103, 'triangle', t, h * 1.04, out);
          this.noise(h, 0.071, amp * 0.127, 2.4, t, h, out);
        }
        break;
      }
      case 'keyboard':
        if (f.play('keyboard', 0.72, 1.642)) break;
        for (let i = 0; i < 7; i++) {
          this.noise(1413, 0.04, 0.28, 1.3, 0.051 * i);
          this.tone(450 + 121 * this.random(), 0.061, 0.1, 'triangle', 0.051 * i);
        }
        break;
      case 'wake':
        this.tone(177, 0.31, 0.28, 'triangle', 0, 343);
        this.tone(259, 0.415, 0.215, 'triangle', 0.12, 167);
        break;
      case 'tease':
      case 'bed':
        this.noise(244, 0.42, 0.28, 1);
        break;
      case 'frenzy':
        this.noise(170, 0.69, 0.34, 0.75, 0, 2014);
        this.chime([63, 67, 72, 79], 0.083, 0.072);
        break;
      case 'chain':
      case 'tv':
        this.chime([79, 72, 67], 0.13, 0.083);
        break;
      case 'task':
      case 'pass':
        this.chime([72, 79], 0.11, 0.061);
        break;
      case 'trick':
        this.chime([79, 83, 86, 91]);
        break;
      case 'caught':
        this.tone(379, 0.47, 0.21, 'triangle', 0, 97);
        this.tone(247, 0.47, 0.22, 'triangle', 0.17, 65);
        break;
      case 'all':
      case 'finish':
      case 'lap':
        this.chime([72, 76, 79, 84], 0.15, 0.09);
        break;
      case 'result':
        this.chime([67, 72, 76, 79, 0, 76, 79, 84], 0.17, 0.105);
        break;
    }
  }
  update(game) {
    if (!this.ctx) return;
    if (this.paused !== (game.paused || document.hidden)) {
      this.paused = game.paused || document.hidden;
      this.levels();
    }
    this.foley.update(game, !this.paused && this.s.sound && !this.s.muted);
    if (!this.s.music || this.paused || this.s.muted) return;
    const c = this.ctx,
      mode = game.phase === 'playing' ? game.mode : 'rest';
    if (mode !== this.mode) {
      this.mode = mode;
      this.next = c.currentTime + 0.09;
      this.beat = 0;
    }
    if (mode === 'rest') return;
    const fast = mode === 'race',
      tempo = fast ? 139 : 98,
      unit = 60 / tempo / 4;
    if (this.next < c.currentTime - 0.18) this.next = c.currentTime + 0.019;
    while (this.next < c.currentTime + 0.133) {
      const b = this.beat % 16,
        bar = Math.floor(this.beat / 16) % 8,
        base = [45, 45, 50, 52, 41, 43, 48, 52][bar];
      const delay = Math.max(0, this.next - c.currentTime + (b % 2 ? unit * 0.19 : 0));
      const drum = this.music;
      if (b % 4 === 0 || b === 11) this.tone(122, 0.22, fast ? 0.26 : 0.175, 'sine', delay, 39, drum);
      if (b % 8 === 4) this.noise(1540, 0.129, 0.129, 0.68, delay, 887, drum);
      if (b % 2 === 0 && fast) this.noise(5790, 0.088, b % 4 ? 0.051 : 0.03, 1.21, delay, 5214, drum);
      const bass = [0, null, null, 7, null, null, 12, null, 0, null, 7, null, null, 9, null, null][b];
      if (bass !== null)
        this.tone(
          note(base - 12 + bass),
          0.425,
          0.216,
          'triangle',
          delay,
          note(base - 12 + bass) * 0.985,
          drum
        );
      if ([2, 7, 10, 14].includes(b)) {
        for (let delta of [12, bar < 2 || bar === 2 ? 15 : 16, 19])
          this.tone(note(base + delta), 0.193, 0.052, 'sine', delay, note(base + delta), drum);
      }
      const top = [
        0, 0, 79, 0, 81, 0, 0, 84, 0, 88, 0, 86, 0, 84, 0, 0, 0, 0, 0, 76, 0, 79, 0, 81, 0, 0, 0, 0, 76, 0, 0,
        0,
      ][this.beat % 32];
      if (top && (bar < 4 || bar === 7)) {
        const f = note(top + (bar > 1 ? -5 : 0));
        this.tone(f, 0.266, 0.048, 'sine', delay, f, drum);
        this.tone(f * 2, 0.128, 0.014, 'sine', delay, f * 2, drum);
      }
      this.next += unit;
      this.beat++;
    }
  }
}
