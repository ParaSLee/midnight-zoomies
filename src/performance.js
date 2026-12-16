// Keep the selected preset as an upper bound. The simulation, race timer,
// hit tests and replays always use the same 90 Hz clock.
export class FrameBudget {
  constructor(preset, limited = false) {
    this.limited = limited;
    this.set(preset);
  }
  set(preset) {
    if (this.preset === preset) return false;
    this.preset = preset;
    this.penalty = 0;
    this.reset();
    return true;
  }
  reset(cooldown = 0.48) {
    this.cooldown = cooldown;
    this.frames = this.duration = this.late = this.stable = this.slow = this.stalled = 0;
  }
  get tier() {
    return Math.max(0, this.preset - this.penalty);
  }
  get scale() {
    const native = [0.661, 0.844, 1][this.preset];
    return native * [1, 0.846, 0.699, 0.581][this.penalty];
  }
  sample(seconds) {
    if (!(seconds > 0.002) || !Number.isFinite(seconds)) return false;
    // A lone resume or compilation spike is harmless. A device taking over
    // 450 ms for every frame still needs a path out of the expensive preset.
    this.stalled = seconds > 0.45 ? this.stalled + 1 : 0;
    if (this.stalled) {
      if (this.stalled >= 3 && this.penalty < 3) {
        this.penalty++;
        this.reset(1.31);
        return true;
      }
      return false;
    }
    if (this.cooldown > 0) {
      this.cooldown -= seconds;
      return false;
    }
    this.frames++;
    this.duration += Math.min(0.13, seconds);
    if (seconds > 0.043) this.late++;
    if (this.duration < 0.86) return false;
    const fps = this.frames / this.duration;
    const delayed = this.late / this.frames;
    const poor = fps < 27 || delayed > 0.23;
    const good = fps > 50 && delayed < 0.032;
    this.slow = poor ? this.slow + this.duration : 0;
    this.stable = good ? this.stable + this.duration : 0;
    this.duration = this.late = this.frames = 0;
    if (this.penalty < 3 && (fps < 20 || this.slow > 1.53)) {
      this.penalty++;
      this.reset(1.31);
      return true;
    }
    if (this.penalty && this.stable > (this.limited ? 15 : 8)) {
      this.penalty--;
      this.reset(2.56);
      return true;
    }
    return false;
  }
  size(width, height, pixelRatio, compact) {
    const w = Math.max(1, width),
      h = Math.max(1, height);
    const limit = this.limited ? 774000 : compact ? 1220000 : 2260000;
    const density = Math.min(1.75, pixelRatio || 1, Math.sqrt(limit / (w * h)), 4096 / Math.max(w, h));
    const scale = density * this.scale;
    return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  }
}
