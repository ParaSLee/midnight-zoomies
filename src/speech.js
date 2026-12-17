import encoded from './assets/voices.mp3';
import { clips } from './voices.js';
import { clamp } from './math.js';

// Decode once at source sample rate, not at the 48/96 kHz output rate.
// No remote speech APIs. A muted or unready decoder must never substitute
// a generic meow under a spoken caption.
export class Speech {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = new Map();
    this.ready = this.decode().catch(() => {
      this.failed = true;
    });
  }
  async decode() {
    const bytes = atob(encoded),
      data = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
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
    const last = clips[clips.length - 1];
    if (!buf || buf.duration < last.start + last.duration - 0.02) throw Error('Incomplete speech bank');
    this.buffer = buf;
  }
  stop(seat) {
    const t = this.ctx.currentTime;
    for (const [id, c] of this.active) {
      if (seat !== undefined && id !== seat) continue;
      this.active.delete(id);
      if (!c.src) continue;
      c.gain.gain.cancelScheduledValues(t);
      c.gain.gain.setTargetAtTime(0, t, 0.005);
      c.src.stop(t + 0.021);
    }
  }
  play(e, output, volume, preview = false) {
    const clip = clips[e.line];
    if (!clip || this.failed) return;
    const seat = preview ? -1 : e.p.i;
    this.stop(seat);
    const entry = {};
    const ctx = this.ctx,
      start = ctx.currentTime;
    this.active.set(seat, entry);
    const begin = () => {
      if (this.active.get(seat) !== entry) return;
      const t = ctx.currentTime,
        rate = clamp(e.rate || 1, 0.55, 2);
      const lag = preview ? 0 : Math.max(0, (t - start) * rate);
      const len = clip.duration - lag;
      if (!this.buffer || len <= 0.05) {
        this.active.delete(seat);
        return;
      }
      const src = (entry.src = ctx.createBufferSource()),
        g = (entry.gain = ctx.createGain());
      src.buffer = this.buffer;
      src.playbackRate.value = rate;
      const amp = volume * (clip.role < 0 ? 0.697 : 0.782);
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
      src.start(t, clip.start + lag, len);
      src.stop(t + len / rate + 0.005);
    };
    if (this.buffer) begin();
    else this.ready.then(begin);
  }
}
