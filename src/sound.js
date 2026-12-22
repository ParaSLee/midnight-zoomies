import { scoreStep } from './arena-music.js';
import { Speech } from './speech.js';
import { clips, rateFor } from './voices.js';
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
  unlock(context) {
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      try {
        this.ctx = context || new Context();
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
      this.speech = new Speech(c);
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
    if (this.paused || !this.s.sound || this.s.muted) this.speech.stop();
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
  preview(skin) {
    if (!this.speech || !this.s.sound || this.s.muted || this.speech.active.has(-1)) return;
    const meows = clips.filter((c) => c.group === 'meow');
    const clip = meows[(skin + (this.previewIndex ?? 0)) % meows.length];
    this.previewIndex = (this.previewIndex ?? 0) + 1;
    this.speech.play({ line: clip.id, rate: rateFor(skin, clip) }, this.effects, 0.926, true);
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
    if (clips[e.line] && e.p) {
      if (this.paused || document.hidden) return;
      const me = e.p === f.game?.player;
      const duck = f.game?.player.speak > 0;
      this.speech.play(e, out, me ? 1 : volume * (e.p.human ? 0.92 : duck ? 0.43 : 0.788));
      return;
    }
    switch (e.type) {
      case 'talent':
        if (e.kind === 'echo' || e.kind === 'stomp' || e.kind === 'ram') {
          this.tone(177, 0.323, volume * 0.29, 'sine', 0, 36, out);
          this.noise(174, 0.241, volume * 0.42, 0.95, 0, 1066, out);
        } else this.chime([71, 78, 83], volume * 0.142, 0.046);
        break;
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
        break;
      case 'whistle':
        this.tone(1931, 0.21, volume * 0.058, 'sine', 0, 2261, out);
        this.tone(2211, 0.138, volume * 0.036, 'sine', 0.115, 2193, out);
        break;
      case 'playWin':
        this.chime([74, 78, 81], 0.13, 0.047);
        break;
      case 'returnBall':
      case 'bumpArena':
        this.tone(171, 0.196, volume * 0.28, 'sine', 0, 61, out);
        this.noise(461, 0.12, volume * 0.27, 0.73, 0, 164, out);
        break;
      case 'arena':
        this.chime([83, 88], volume * 0.12, 0.058);
        break;
      case 'damage':
        if (e.power || e.armored)
          this.tone(e.power ? 140 : 338, 0.2, volume * 0.284, 'triangle', 0, e.power ? 51 : 156, out);
        if (e.power) this.noise(234, 0.247, volume * 0.72, 0.81, 0, 61, out);
        break;
      case 'knockout':
        this.tone(184, 0.53, volume * 0.327, 'triangle', 0, 37, out);
        this.noise(376, 0.29, volume * 0.51, 0.7, 0, 92, out);
        this.chime(e.attacker === f.game?.player.i ? [72, 79, 84] : [60, 56], 0.099, 0.08);
        break;
      case 'clash':
        this.noise(2048, 0.11, volume * 0.52, 1.27, 0, 373, out);
        this.tone(261, 0.197, volume * 0.39, 'sine', 0, 74, out);
        this.tone(1219, 0.372, volume * 0.117, 'triangle', 0.018, 1482, out);
        break;
      case 'flurry':
        this.noise(672, 0.213, volume * 0.25, 0.73, 0, 1503, out);
        break;
      case 'sidestep':
        this.noise(1273, 0.176, volume * 0.238, 0.47, 0, 213, out);
        if (e.power) this.tone(713, 0.176, volume * 0.182, 'sine', 0.031, 1686, out);
        break;
      case 'clap':
        this.noise(2260, 0.107, volume * 0.486, 1.34, 0, 558, out);
        this.tone(871, 0.132, volume * 0.16, 'triangle', 0.014, 986, out);
        this.tone(1306, 0.167, volume * 0.147, 'triangle', 0.078, 1522, out);
        break;
      case 'slap': {
        // Pads striking fur: short rub, then the weight of the body.
        // Keep it well below the voice, with no pitched imitation of a cry.
        const kick = e.kind === 'kick';
        const heavy = e.kind === 'pounce' || (kick && e.count === 3);
        const bright = e.kind === 'box';
        const weight = heavy ? 1.22 : kick ? 0.76 : 1;
        this.noise(
          bright ? 2570 : kick ? 1380 : 1860,
          heavy ? 0.144 : 0.084,
          volume * (bright ? 0.41 : 0.35) * weight,
          1.18,
          0,
          bright ? 720 : 392,
          out
        );
        this.tone(
          heavy ? 176 : kick ? 225 : bright ? 363 : 308,
          heavy ? 0.154 : 0.093,
          volume * 0.29 * weight,
          'sine',
          0.002,
          heavy ? 53 : 91,
          out
        );
        if (bright || kick || heavy) this.noise(1058, 0.067, volume * 0.17, 0.82, 0.019, 235, out);
        break;
      }
      case 'stamp':
        for (const delay of [0, 0.037]) {
          this.noise(619, 0.143, volume * 0.275, 1.6, delay, 231, out);
          this.tone(139, 0.129, volume * 0.217, 'sine', delay, 62, out);
        }
        break;
      case 'spring':
        this.noise(993, 0.169, volume * 0.146, 0.72, 0, 264, out);
        this.tone(121, 0.123, volume * 0.12, 'sine', 0.002, 59, out);
        break;
      case 'touch':
        if (e.soft) this.tone(141, 0.417, 0.084 * volume, 'triangle', 0, 81, out);
        else this.noise(742, 0.079, 0.1 * volume, 1.3, 0, 418, out);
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
    if (!this.paused && this.s.sound && !this.s.muted) this.speech.warm(game);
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
      if (game.field) {
        this.next += scoreStep(this, game, Math.max(0, this.next - c.currentTime));
        this.beat++;
        continue;
      }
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
