import { audioBytes } from './audio-data.js';
import encoded from './assets/voices.mp3';
import { clips, callGroup, sampleFor } from './voices.js';
import { clamp } from './math.js';

// Decode once at source sample rate, not at the 48/96 kHz output rate.
// A network burst or rapid input must never chop off the preceding call.
export class Speech {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = new Map();
    this.short = Array.isArray(encoded);
    this.samples = new Map();
    this.ready = this.short
      ? Promise.resolve()
      : this.decode(encoded)
          .then((buf) => {
            const last = clips[clips.length - 1];
            if (!buf || buf.duration < last.start + last.duration - 0.02) throw Error('Incomplete cat bank');
            this.buffer = buf;
          })
          .catch(() => {
            this.failed = true;
          });
  }
  async decode(url) {
    const data = await audioBytes(url, 'high');
    let decoder = this.ctx;
    try {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (Offline) decoder = new Offline(1, 1, 24000);
    } catch {}
    let buf;
    try {
      buf = await decoder.decodeAudioData(data.buffer.slice(0));
    } catch {
      buf = await this.ctx.decodeAudioData(data.buffer);
    }
    return buf;
  }
  // Stream only relevant recordings on the web. Reuse the fetch when a
  // press arrives while that precise clip is still being prepared.
  prepare(clip) {
    if (!this.short || !clip) return this.ready;
    if (this.samples.has(clip.id)) return this.samples.get(clip.id);
    const work = this.decode(encoded[clip.id][0]).catch(() => {
      this.samples.delete(clip.id);
      if (this.next === clip.id) this.next = null;
      return null;
    });
    this.samples.set(clip.id, work);
    if (this.samples.size > 18) this.samples.delete(this.samples.keys().next().value);
    return work;
  }
  warm(game) {
    if (!this.short || !game.player || game.phase !== 'playing') return;
    const c = game.player,
      now = this.ctx.currentTime;
    if (now < (this.warmAt || 0)) return;
    this.warmAt = now + 0.27;
    const clip = sampleFor(c, callGroup(game, c), false);
    if (this.next === clip.id && this.samples.has(this.next)) return;
    this.next = clip.id;
    this.prepare(clip);
  }
  stop(seat) {
    const t = this.ctx.currentTime;
    for (const [id, c] of this.active) {
      if (seat !== undefined && id !== seat) continue;
      this.active.delete(id);
      if (!c.src || c.until <= t) continue;
      c.gain.gain.cancelScheduledValues(t);
      c.gain.gain.setTargetAtTime(0, t, 0.005);
      c.src.stop(t + 0.021);
    }
  }
  play(e, output, volume, preview = false) {
    const clip = clips[e.line];
    if (!clip || this.failed) return;
    const seat = preview ? -1 : e.p.i;
    const previous = this.active.get(seat);
    const ctx = this.ctx;
    // A delayed 'ended' callback (or an OfflineAudioContext that has not
    // rendered yet) must not suppress a new breath after the last sample.
    if (previous && (!previous.src || previous.until > ctx.currentTime)) return false;
    const entry = {};
    this.active.set(seat, entry);
    const begin = (buffer) => {
      if (this.active.get(seat) !== entry) return;
      const t = ctx.currentTime,
        rate = clamp(e.rate || 1, 0.55, 2);
      const len = clip.duration;
      if (!buffer || len <= 0.05) {
        this.active.delete(seat);
        return;
      }
      const src = (entry.src = ctx.createBufferSource()),
        g = (entry.gain = ctx.createGain());
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const amp = volume * 0.76;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.setValueAtTime(amp, t + len / rate - 0.013);
      g.gain.linearRampToValueAtTime(0, t + len / rate);
      src.connect(g);
      g.connect(output);
      src.onended = () => {
        if (this.active.get(seat) === entry) this.active.delete(seat);
        src.disconnect();
        g.disconnect();
      };
      src.start(t, this.short ? encoded[clip.id][1] : clip.start, len);
      entry.until = t + len / rate + 0.005;
      src.stop(entry.until);
    };
    if (this.short) this.prepare(clip).then(begin);
    else if (this.buffer) begin(this.buffer);
    else this.ready.then(() => begin(this.buffer));
    return true;
  }
}
