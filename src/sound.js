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
    this.lastHit = 0;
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
      this.music.connect(this.main);
      this.main.connect(comp);
      comp.connect(c.destination);
      this.sample = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const a = this.sample.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      this.main.gain.value = 0.61;
      this.effects.gain.value = this.s.sound && !this.s.muted ? 0.85 : 0;
      this.music.gain.value = this.s.music && !this.s.muted ? 0.47 : 0;
      this.next = c.currentTime + 0.09;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  levels() {
    if (!this.ctx) return;
    const c = this.ctx;
    this.effects.gain.setTargetAtTime(this.s.sound && !this.s.muted ? 0.85 : 0, c.currentTime, 0.027);
    this.music.gain.setTargetAtTime(
      !this.paused && this.s.music && !this.s.muted ? 0.47 : 0,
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
    o.start(t, Math.random() * 0.6);
    o.stop(t + dur + 0.01);
  }
  meow(id = 0) {
    if (!this.ctx || !this.s.sound) return;
    const c = this.ctx,
      t = c.currentTime,
      pitch = [1, 1.19, 0.88, 1.08][id],
      len = [0.62, 0.48, 0.71, 0.57][id];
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
    amp.connect(this.effects);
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
    if (!c || !this.s.sound) return;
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
        this.meow(0);
        break;
      case 'meow':
        this.meow(e.skin);
        break;
      case 'jump':
        this.noise(536, 0.253, 0.21, 1.3, 0, 1752);
        this.tone(252, 0.245, 0.133, 'sine', 0.01, 712);
        break;
      case 'land':
        this.noise(145, 0.126, e.hard ? 0.46 : 0.28, 1.24);
        this.tone(121, 0.112, 0.16, 'sine', 0, 55);
        break;
      case 'step': {
        let pitch = (e.soft ? 291 : 651) + Math.random() * 110;
        this.noise(pitch, 0.065, e.soft ? 0.093 : 0.143, 0.94);
        this.tone(Math.random() * 45 + 155, 0.053, 0.107, 'sine', 0, 83);
        if (e.speed > 1.51) this.noise(pitch * 1.27, 0.031, 0.067, 1, 0.028);
        break;
      }
      case 'fish':
        this.chime([85, 92], 0.093, 0.057);
        break;
      case 'hit':
        this.tone(149, 0.29, 0.31, 'triangle', 0, 49);
        this.noise(412, 0.213, 0.29, 1.01);
        break;
      case 'hiss':
        this.noise(5500, 0.37, 0.12, 3, 0, 2150);
        break;
      case 'swipe':
        this.noise(1649, 0.245, 0.211, 0.71, 0, 310);
        break;
      case 'break': {
        const amp = e.me ? 0.32 : 0.065;
        const paper = e.prop.kind === 'tissue',
          tin = e.prop.kind === 'tin';
        this.noise(paper ? 3178 : 1078, 0.41, amp, 0.65, 0, 3200);
        this.tone(136, 0.19, amp, 'sine', 0, 52);
        for (let i = 0; i < 9; i++) {
          const t = i ** 1.31 * 0.019,
            f = 714 + Math.random() * 1997;
          if (!paper) this.tone(f * (tin ? 0.72 : 1), 0.24, amp * 0.26, 'triangle', t, f * 1.04);
          this.noise(f, 0.071, amp * 0.31, 2.4, t);
        }
        break;
      }
      case 'keyboard':
        for (let i = 0; i < 7; i++) {
          this.noise(1413, 0.04, 0.28, 1.3, 0.051 * i);
          this.tone(450 + 121 * Math.random(), 0.061, 0.1, 'triangle', 0.051 * i);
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
    if (!this.s.music || this.paused) return;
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
