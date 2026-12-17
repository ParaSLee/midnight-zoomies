// Store control changes, not images. The same seeded simulation can be rendered
// again from either direction without saving anything outside this page.
export class Replay {
  constructor() {
    this.clear();
  }
  clear() {
    this.size = 0;
    this.runs = [];
    this.route = [];
    this.events = [];
    this.rewind();
  }
  rewind() {
    this.index = 0;
    this.left = 0;
    this.position = 0;
  }
  contact(game, e) {
    if (e.type === 'knockout' || (e.type === 'damage' && e.power) || e.type === 'clash') {
      this.events.push({ type: e.type, t: game.elapsed, a: e.attacker ?? e.other, b: e.p.i });
    }
  }
  record(game, input) {
    // Fifteen visual samples a second let the replay camera look ahead.
    // Inputs below remain the only authority for simulation and scoring.
    if (!game.field && game.phase === 'playing' && this.size % 6 === 0) {
      const { x, y, z, s, angle, jump } = game.player;
      const sample = { t: game.elapsed, s, x, y, z, angle, jump, others: [] };
      for (const c of game.cats) {
        if (c !== game.player && Math.abs(c.s - s) < 3.74) sample.others.push(c.x, c.y + 0.235, c.z);
      }
      // Include nearby moveable occluders, including bouncing or rolling
      // objects. Re-use the rigid bodies' centres instead of the spawn point.
      for (const b of game.dynamics.bodies) {
        const p = b.position;
        if (b.prop.shattered || Math.abs(p.x - x) > 3.18 || Math.abs(p.z - z) > 3.18) continue;
        if (b.prop.broken || b.prop.cy > 0.084) sample.others.push(p.x, p.y, p.z);
      }
      for (const v of game.robots)
        if (Math.abs(v.x - x) < 3.18 && Math.abs(v.z - z) < 3.18) sample.others.push(v.x, v.h * 0.5, v.z);
      this.route.push(sample);
    }
    const p = game.pressed;
    const bits =
      (input.boost ? 1 : 0) |
      (input.brake ? 2 : 0) |
      (input.nap ? 4 : 0) |
      (p.jump ? 8 : 0) |
      (p.meow ? 16 : 0) |
      (p.paw ? 32 : 0) |
      (game.player.jumpQueue > 0 ? 64 : 0) |
      (p.chatter ? 128 : 0) |
      (input.meowHeld ? 256 : 0) |
      (input.chatterHeld ? 512 : 0) |
      (input.pawHeld ? 1024 : 0) |
      ((input.voice || 0) << 11) |
      (p.dodge ? 1 << 18 : 0);
    const x = input.x || 0,
      z = game.field ? input.z || 0 : 0,
      prev = this.runs[this.runs.length - 1];
    if (prev && prev.x === x && prev.z === z && prev.bits === bits) prev.n++;
    else this.runs.push({ x, z, bits, n: 1 });
    this.size++;
  }
  read(game) {
    if (this.position >= this.size) return null;
    if (!this.left) this.left = this.runs[this.index].n;
    const { x, z, bits } = this.runs[this.index];
    if (!--this.left) this.index++;
    this.position++;
    if (bits & 8) game.tap('jump');
    if (bits & 16) game.tap('meow');
    if (bits & 32) game.tap('paw');
    if (bits & 128) game.tap('chatter');
    if (bits & (1 << 18)) game.tap('dodge');
    // Pausing live play cancels a buffered jump.
    if (!(bits & 64)) game.player.jumpQueue = 0;
    return {
      x,
      z,
      voice: (bits >>> 11) & 127,
      meowHeld: !!(bits & 256),
      chatterHeld: !!(bits & 512),
      pawHeld: !!(bits & 1024),
      boost: !!(bits & 1),
      brake: !!(bits & 2),
      nap: !!(bits & 4),
    };
  }
}
