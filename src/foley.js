import { audioBytes } from './audio-data.js';
import encoded from './assets/foley.mp3';
import samples from './assets/samples.json';
import { clamp, cos, sin } from './math.js';

// One short bank, decoded once locally after the first user gesture.
// A browser without MP3 decoding can still use the synthesised effects.
export class Foley {
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
    this.loops = new Map();
    this.pans = Array.from({ length: 9 }, (_, i) => {
      if (!ctx.createStereoPanner || i === 4) return bus;
      const p = ctx.createStereoPanner();
      p.pan.value = (i - 4) * 0.207;
      p.connect(bus);
      return p;
    });
    this.ready = this.load().catch(() => {
      this.failed = true;
    });
  }
  async load() {
    const data = await audioBytes(encoded);
    const b = await this.ctx.decodeAudioData(data.buffer);
    if (!b || b.duration < 37) throw Error('Incomplete audio bank');
    this.buffer = b;
  }
  position(p) {
    const g = this.game;
    if (!p || !g || p === g.player) return { out: this.bus, volume: 1 };
    const c = g.player;
    const dx = p.x - c.x,
      dz = p.z - c.z;
    const r = Math.hypot(dx, dz);
    const direction = g.mode === 'race' ? c.angle : g.cameraYaw;
    const side = (cos(direction) * dx - sin(direction) * dz) / (r + 0.36);
    const out = this.pans[clamp(4 + Math.round(side * 4), 0, 8)];
    return { out, volume: 1 / (1 + 0.306 * r + 0.043 * r * r) };
  }
  play(name, level = 1, rate = 1, out = this.bus, delay = 0) {
    if (!this.buffer) return false;
    if (level < 0.002) return true;
    const ctx = this.ctx;
    const src = ctx.createBufferSource(),
      amp = ctx.createGain();
    const [from, len] = samples[name];
    src.buffer = this.buffer;
    src.playbackRate.value = rate;
    src.connect(amp);
    amp.gain.value = level;
    amp.connect(out);
    const t = ctx.currentTime + delay;
    src.start(t, from, len);
    src.stop(t + len / rate + 0.01);
    return true;
  }
  loop(name, level, rate = 1) {
    const ctx = this.ctx,
      now = ctx.currentTime;
    let current = this.loops.get(name);
    if (!current && !level) return;
    if (!current) {
      const [from, len] = samples[name];
      const src = ctx.createBufferSource(),
        amp = ctx.createGain();
      src.buffer = this.buffer;
      src.loop = true;
      src.loopStart = from;
      src.loopEnd = from + len;
      src.playbackRate.value = rate;
      amp.gain.value = 0;
      src.connect(amp);
      amp.connect(this.bus);
      src.start(now, from);
      current = { src, amp, level: 0 };
      this.loops.set(name, current);
    }
    if (Math.abs(level - current.level) > 0.001) {
      current.amp.gain.setTargetAtTime(level, now, level ? 0.31 : 0.065);
      current.level = level;
    }
    if (!level) {
      current.src.stop(now + 0.254);
      this.loops.delete(name);
    }
  }
  update(game, active) {
    this.game = game;
    if (!this.buffer) return;
    const id = game.map;
    const free = game.mode !== 'race';
    const rest = game.mode === 'menu';
    const play = active && game.phase !== 'result';
    const a = play ? (rest ? 0.68 : game.field ? 0.16 : free ? 0.54 : 0.398) : 0;
    this.loop(
      'purr',
      play && (rest || (!game.field && !game.player.speak && game.player.nap > 0.68)) ? 0.281 : 0,
      [0.961, 1.101, 0.924, 1.027, 0.876, 1.163][game.skin]
    );
    this.loop('rain', id === 0 ? a * 0.626 : 0, 0.904);
    this.loop('cicada', !game.field && id === 1 ? a * 0.087 : 0, 0.966);
    this.loop(
      'birds',
      game.field ? 0 : id === 2 ? a * 0.204 : id === 1 ? a * 0.093 : id === 3 ? a * 0.126 : 0,
      id === 1 ? 0.913 : id === 3 ? 0.793 : 1.06
    );
  }
}
