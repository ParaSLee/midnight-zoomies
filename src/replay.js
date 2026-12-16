// Store control changes, not images. The same seeded simulation can be rendered
// again from either direction without saving anything outside this page.
export class Replay {
  constructor() {
    this.clear();
  }
  clear() {
    this.size = 0;
    this.runs = [];
    this.rewind();
  }
  rewind() {
    this.index = 0;
    this.left = 0;
    this.position = 0;
  }
  record(game, input) {
    const p = game.pressed;
    const bits =
      (input.boost ? 1 : 0) |
      (input.brake ? 2 : 0) |
      (input.nap ? 4 : 0) |
      (p.jump ? 8 : 0) |
      (p.meow ? 16 : 0) |
      (p.paw ? 32 : 0) |
      (game.player.jumpQueue > 0 ? 64 : 0);
    const x = input.x || 0,
      prev = this.runs.at(-1);
    if (prev && prev.x === x && prev.bits === bits) prev.n++;
    else this.runs.push({ x, bits, n: 1 });
    this.size++;
  }
  read(game) {
    if (this.position >= this.size) return null;
    if (!this.left) this.left = this.runs[this.index].n;
    const { x, bits } = this.runs[this.index];
    if (!--this.left) this.index++;
    this.position++;
    if (bits & 8) game.tap('jump');
    if (bits & 16) game.tap('meow');
    if (bits & 32) game.tap('paw');
    // Pausing live play cancels a buffered jump.
    if (!(bits & 64)) game.player.jumpQueue = 0;
    return { x, boost: !!(bits & 1), brake: !!(bits & 2), nap: !!(bits & 4) };
  }
}
