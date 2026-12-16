import { angleDiff, clamp, mix } from './math.js';

// The renderer can run at 30, 60, 120 Hz or any variable rate. It samples
// between the two most recent 90 Hz physics poses. Never write an intermediate
// position back into the collision solver, the timer or the input recording.
const catKeys = [
  'x',
  'y',
  'z',
  's',
  'lean',
  'jump',
  'nap',
  'vy',
  'speed',
  'travel',
  'stumble',
  'land',
  'speak',
  'attention',
  'lift',
];
const personKeys = ['x', 'z', 'sit', 'stand'];
const cleanerKeys = ['x', 'z'];

function channel(src, keys, heading) {
  const before = {},
    out = Object.create(src);
  return {
    out,
    capture() {
      for (const key of keys) before[key] = src[key];
      before.turn = src[heading];
      before.phase = src.phase;
    },
    sample(f) {
      if (Math.abs(src.x - before.x) > 0.29 || Math.abs(src.z - before.z) > 0.29) f = 1;
      for (const key of keys) {
        const a = before[key],
          b = src[key];
        out[key] = a === undefined || b === undefined ? b : mix(a, b, f);
      }
      out[heading] = before.turn + angleDiff(before.turn, src[heading]) * f;
      if (before.phase !== undefined) {
        const step = src.phase - before.phase;
        out.phase = (1 + before.phase + (step - Math.round(step)) * f) % 1;
      }
    },
  };
}

export class FrameBlend {
  reset(game) {
    this.ready = false;
    this.channels = [];
    const copy = (p, keys, k = 'angle') => {
      const c = channel(p, keys, k);
      this.channels.push(c);
      return c.out;
    };
    const view = (this.view = Object.create(game));
    view.cats = game.cats.map((c) => copy(c, catKeys));
    view.player = view.cats[0];
    view.robots = game.robots.map((robot) => copy(robot, cleanerKeys));
    view.owner = copy(game.owner, personKeys, 'yaw');
    this.prev = game.person.bones.map((m) => m.clone());
    view.person = Object.create(game.person);
    view.person.bones = game.person.bones.map((m) => m.clone());
  }
  capture(game) {
    this.ready = true;
    this.staged = game.staged;
    for (const c of this.channels) c.capture();
    for (let i = 0; i < this.prev.length; i++) this.prev[i].copy(game.person.bones[i]);
  }
  sample(game, t) {
    if (!this.ready || game.phase === 'menu' || this.staged !== game.staged) return game;
    const f = clamp(t);
    const view = this.view;
    view.blend = f;
    for (const c of this.channels) c.sample(f);
    // Blend already deformed transforms so a planted foot stays planted.
    // A rigid joint rotates by a few degrees at most in one physics tick.
    for (let i = 0; i < this.prev.length; i++) {
      const start = this.prev[i].elements;
      const end = game.person.bones[i].elements;
      const out = view.person.bones[i].elements;
      for (let k = 0; k < 16; k++) out[k] = mix(start[k], end[k], f);
    }
    return view;
  }
}
