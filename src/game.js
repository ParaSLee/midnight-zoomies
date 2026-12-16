import { PI, clamp, mix, step, damp, dampAngle, dist, mod, sin, cos, rng } from './math.js';
import {
  start,
  bed,
  desk,
  track,
  trackLength,
  solids,
  touches,
  floorAt,
  breakables,
  vacuums,
  room,
} from './level.js';
import { pathfind, resolve, visible } from './navigation.js';

export const propNames = { tin: '罐头', vase: '花瓶', tissue: '纸巾盒', plates: '盘子', mug: '马克杯' };
export const difficulty = [
  { title: '悠闲', factor: 0.91, stun: 0.32 },
  { title: '标准', factor: 1, stun: 0.49 },
  { title: '狂飙', factor: 1.14, stun: 0.62 },
];
const lanes = [-0.13, -0.91, 0.406, 0.986];
const sprintCost = 29,
  gravity = 13.8,
  jumpSpeed = 5.25;
const raceBlocks = solids.filter((b) => b.h < 1.19);
const bedroomSpot = { x: 13.94, z: 0.16 };
const bedside = { x: 13.68, z: 1.99 };
const resetTimers = [
  'stun',
  'swipe',
  'speak',
  'daze',
  'wobble',
  'vault',
  'jumpQueue',
  'jumpCooldown',
  'boostBuff',
  'immunity',
  'slow',
  'stumble',
  'afterJump',
  'boostLock',
  'foot',
];
const closeToBed = (p) => Math.abs(p.x - bed.x) < 2.05 && Math.abs(p.z - bed.z) < 1.49;
function slot(id, i) {
  const s = i === 0 ? 0 : i === 2 ? -0.151 : i === 3 ? -0.02 : -0.062;
  const obj = {
    i,
    id,
    s,
    lane: lanes[i],
    x: lanes[i],
    z: start.z - s,
    y: 0,
    vy: 0,
    angle: 0,
    lean: 0,
    speed: 0,
    side: 0,
    phase: i * 0.27,
    jump: 0,
    ground: true,
    floor: 0,
    nap: 0,
    napTime: 0,
    stamina: 100,
    boosting: false,
    elapsed: 0,
    finish: 0,
  };
  for (const key of resetTimers) obj[key] = 0;
  return obj;
}
function fishAt(s, lane, y) {
  const q = track(s, lane);
  return { x: q.x, z: q.z, y: y ?? floorAt(q, 0.86) + 0.24, s, taken: false };
}
export const freeFish = [
  [1.28, 3.16, 0.28],
  [-2.61, 6.84, 1.02],
  [-3.82, -0.56, 1.03],
  [0.34, -4.06, 0.68],
  [-0.22, -8.38, 0.25],
  [6.51, -3.5, 0.23],
  [8.24, -8.6, 0.25],
  [13.54, -6.07, 0.25],
  [10.09, -0.61, 0.7],
  [12.57, 0.35, 0.87],
  [13.6, 4.68, 0.99],
  [8.68, 6.25, 0.71],
  [5.45, 8.22, 0.25],
  [2.63, 9.34, 0.25],
];
function treats(mode) {
  if (mode === 'free') return freeFish.map(([x, z, y]) => ({ x, z, y, taken: false }));
  return [
    [2.48, 0.39],
    [3.89, 0.58],
    [5.26, 0.61],
    [6.77, 0.26],
    [8.19, -0.66],
    [9.38, -0.8],
    [10.63, -0.76],
    [13.47, 0.07],
    [14.84, 0.06],
    [16.18, 0.04],
    [18.29, 0.56],
    [19.61, 0.54],
    [20.88, 0.5],
    [23.07, -0.49],
    [24.32, -0.57],
    [25.58, -0.55],
    [27.46, -0.47],
    [28.76, -0.66],
    [30.11, -0.61],
    [32.44, 0.14, 1.15],
    [33.61, 0.14, 1.12],
    [35.12, 0.12, 0.41],
    [37.03, 0.05, 1.18],
    [38.17, 0.06, 0.96],
    [40.28, 0.81],
    [41.56, 0.93],
    [42.76, 0.87],
    [44.18, 0.61],
    [46.42, 0.39],
    [47.82, 0.28],
    [49.05, -0.41],
    [50.52, -0.81],
    [51.77, -0.85],
    [53.64, -0.4],
  ].map((v) => fishAt(...v));
}
function defaultOwner() {
  return {
    x: bedroomSpot.x,
    z: bedroomSpot.z,
    yaw: -PI * 0.5,
    sit: 0,
    stand: 0,
    speed: 0,
    fooled: false,
    checking: 0,
    surprise: 0,
    mode: 'asleep',
    time: 0,
    route: [],
    repath: 0,
    caughtCD: 0,
  };
}
export const taskList = [
  { key: 'smash', title: '打翻 5 件物品', total: 5, tip: '冲过去，或在旁边挥爪' },
  { key: 'keys', title: '踩上电脑键盘', total: 1, tip: '书房窗台下方的长桌' },
  { key: 'wake', title: '逗醒熟睡的主人', total: 1, tip: '跳上床，或在床边喵叫' },
  { key: 'hide', title: '在主人面前装睡', total: 1, tip: '等主人靠近，按住装睡' },
];

export class Game {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.reset('menu', 0);
  }
  reset(mode, skin = 0, laps = 1, level = 1) {
    this.mode = mode;
    this.replay = false;
    this.laps = laps;
    this.level = level;
    this.skin = skin;
    this.random = rng(9457 + level * 31 + skin * 51);
    this.phase = mode === 'race' ? 'countdown' : mode === 'free' ? 'playing' : 'menu';
    this.paused = false;
    this.elapsed = 0;
    this.time = 0;
    this.countdown = mode === 'race' ? 2.7 : 0;
    this.countDigit = 0;
    this.cats = [0, 1, 2, 3].map((_, i) => slot((skin + i) % 4, i));
    this.player = this.cats[0];
    this.owner = defaultOwner();
    if (mode === 'free') {
      this.cats.slice(1).forEach((c, i) => {
        c.s = 9 + i * 14;
        c.lane = [-0.92, 0.31, 0.91][i];
        const p = track(c.s, c.lane);
        Object.assign(c, { x: p.x, z: p.z, angle: p.yaw, y: floorAt(p, 1.22) });
      });
    }
    this.props = breakables.map((p) => ({ ...p, broken: false }));
    this.fish = treats(mode);
    this.robots = vacuums(0);
    this.rolling = [];
    this.frenzy = 0;
    this.loud = false;
    this.tv = false;
    this.remoteCD = 0;
    this.display = 'clock';
    this.rank = 1;
    this.lap = 1;
    this.combo = 0;
    this.comboTime = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.fishCount = 0;
    this.noise = 0;
    this.bump = 0;
    this.wakeCount = 0;
    this.broken = 0;
    this.over = 0;
    this.evaded = 0;
    this.jumps = 0;
    this.clean = 0;
    this.crashes = 0;
    this.lapTimes = [];
    this.lapTime = 0;
    this.hint = null;
    this.slept = false;
    this.sleepWin = false;
    this.inspectTime = 0;
    this.inspectLimit = 5.6;
    this.verdictTime = 0;
    this.finalRank = 0;
    this.tasks = { smash: 0, wake: 0, hide: 0, keys: 0 };
    this.allDone = false;
    this.cameraYaw = 0;
    this.pitch = 0;
    this.comboFlash = 0;
    this.wasBed = false;
    this.wasKeys = false;
    this.room = room(this.player.x, this.player.z);
    this.pressed = {};
    this.event('reset', { mode });
  }
  event(type, data = {}) {
    this.onEvent({ type, ...data });
  }
  tap(action) {
    if (this.paused) return;
    this.pressed[action] = true;
    if (action === 'jump') this.player.jumpQueue = 0.19;
    if (action === 'center' && this.mode === 'free') {
      this.cameraYaw = this.player.angle;
      this.pitch = 0;
    }
  }
  orbit(dx, dy) {
    if (this.paused || this.mode !== 'free') return;
    this.cameraYaw -= dx;
    this.pitch = clamp(this.pitch + dy, -0.16, 0.65);
  }
  objective(key, n = 1) {
    if (this.mode !== 'free' || this.allDone) return;
    const t = taskList.find((t) => t.key === key);
    if (!t || this.tasks[key] >= t.total) return;
    this.tasks[key] = Math.min(t.total, this.tasks[key] + n);
    if (this.tasks[key] === t.total) {
      this.event('task', { task: t });
      this.score += 200;
      this.allDone = taskList.every((t) => this.tasks[t.key] >= t.total);
      if (this.allDone) this.event('all');
    }
  }
  award(n, what, position = this.player, link = true) {
    if (link) {
      this.combo = this.comboTime > 0 ? Math.min(12, this.combo + 1) : 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTime = 2.37;
      this.comboFlash = 0.36;
    }
    const points = Math.round(n * (link ? 1 + Math.max(0, this.combo - 1) * 0.16 : 1));
    this.score += points;
    this.event('award', { points, what, p: { ...position } });
  }
  addNoise(v) {
    this.noise = clamp(this.noise + v, 0, 100);
  }
  wake(force = false) {
    const o = this.owner;
    if (o.mode !== 'asleep') return;
    if (!force && this.noise < 99.9) return;
    o.mode = 'rise';
    o.time = 0;
    o.surprise = 1;
    this.wakeCount++;
    this.event('wake', { near: dist(o, this.player) < 5 });
    this.objective('wake');
    this.noise = 100;
  }
  jump(c, auto = false) {
    c.ground = false;
    c.vy = auto ? jumpSpeed * 0.965 : jumpSpeed;
    c.jumpQueue = 0;
    c.jumpCooldown = 0.23;
    c.jump = 0;
    c.afterJump = auto ? 0 : 0.82;
    if (c === this.player) {
      if (!auto) {
        this.event('jump');
        this.jumps++;
        this.addNoise(2);
      }
      c.nap = 0;
    }
  }
  breakOne(b, c, byPaw = false) {
    if (b.broken) return;
    b.broken = true;
    const me = c === this.player;
    this.event('break', { prop: b, angle: c.angle, me, byPaw });
    if (b.kind === 'tin') {
      const speed = byPaw ? 4.36 : Math.max(2.7, c.speed * 0.93);
      const theta = c.angle + this.random(-0.25, 0.25);
      this.rolling.push({
        x: b.x,
        y: b.y + 0.12,
        z: b.z,
        vx: -sin(theta) * speed,
        vz: -cos(theta) * speed,
        vy: byPaw ? 2.02 : 1.51,
        id: b.id,
        spin: 0,
        angle: theta,
        life: 5,
        who: c,
        chain: 0,
      });
    }
    if (me) {
      this.broken++;
      this.objective('smash');
      this.award(byPaw ? 85 : 60, propNames[b.kind], b);
      this.addNoise(b.kind === 'vase' || b.kind === 'plates' ? 21 : 12);
      c.stamina = Math.min(100, c.stamina + 6);
      c.boostBuff = Math.max(c.boostBuff, 0.18);
    }
  }
  looseCans(dt) {
    for (let i = this.rolling.length - 1; i >= 0; i--) {
      const can = this.rolling[i];
      can.life -= dt;
      if (can.life <= 0) {
        this.rolling.splice(i, 1);
        continue;
      }
      const next = { x: can.x + can.vx * dt, z: can.z + can.vz * dt };
      const collision = resolve(next, can, 0.088, solids, 0.042);
      if (collision) {
        if (Math.abs(next.x - (can.x + can.vx * dt)) > 0.0001) can.vx *= -0.49;
        if (Math.abs(next.z - (can.z + can.vz * dt)) > 0.0001) can.vz *= -0.49;
      }
      can.x = next.x;
      can.z = next.z;
      const floor = floorAt(can, can.y + 0.014) + 0.117;
      can.vy -= 11.9 * dt;
      can.y += can.vy * dt;
      if (can.y < floor) {
        can.y = floor;
        can.vy *= -0.34;
        const drag = Math.exp(-dt * 1.92);
        can.vx *= drag;
        can.vz *= drag;
      }
      let speed = Math.hypot(can.vx, can.vz);
      can.spin += (speed * dt) / 0.114;
      if (speed < 0.68) continue;
      for (let b of this.props) {
        if (!b.broken && dist(b, can) < 0.223 && Math.abs(b.y + 0.141 - can.y) < 0.225) {
          this.breakOne(b, can.who);
          can.vx *= 0.57;
          can.vz *= 0.57;
          can.chain++;
          if (can.who === this.player) this.event('chain');
        }
      }
    }
  }
  swipe(c) {
    c.swipe = 0.38;
    this.event('swipe');
    this.addNoise(5);
    const target = { x: c.x - 0.245 * sin(c.angle), z: c.z - 0.245 * cos(c.angle) };
    for (let b of this.props) {
      if (!b.broken && dist(target, b) < 0.59 && Math.abs(c.y - b.y) < 0.5) this.breakOne(b, c, true);
    }
    for (let cat of this.cats.slice(1)) {
      if (dist(cat, target) < 0.65 && Math.abs(c.y - cat.y) < 0.51 && cat.immunity <= 0) {
        cat.daze = 0.72;
        cat.immunity = 2.12;
        cat.wobble = 0.47;
        this.award(55, '抢位', cat);
        this.event('hiss');
      }
    }
    if (
      this.mode === 'free' &&
      this.remoteCD <= 0 &&
      Math.hypot(target.x - 0.09, target.z + 3.878) < 0.827 &&
      c.y > 0.19
    ) {
      this.tv = !this.tv;
      this.remoteCD = 0.83;
      this.event('tv', { on: this.tv });
      if (this.tv) {
        this.addNoise(37);
        this.award(135, '深夜电视');
      }
    }
    this.tease(c, 0.94);
  }
  meow(c) {
    c.speak = 0.87;
    this.addNoise(14);
    this.event('meow', { skin: c.id });
    this.tease(c, 2.66);
    for (let cat of this.cats.slice(1))
      if (dist(c, cat) < 1.76 && cat.immunity <= 0) {
        cat.wobble = 0.58;
        cat.immunity = 1.42;
      }
  }
  tease(c, r) {
    const o = this.owner;
    if (o.caughtCD > 0) return;
    if (dist(c, o) < r || (o.mode === 'asleep' && closeToBed(c))) {
      this.award(100, o.mode === 'asleep' ? '叫早服务' : '逗主人');
      this.wake(true);
      o.surprise = 1;
      o.checking = 0.1;
      o.caughtCD = 1.16;
      this.event('tease');
    }
  }
  action(c) {
    if (this.pressed.paw && c.swipe <= 0) this.swipe(c);
    if (this.pressed.meow && c.speak <= 0) this.meow(c);
    if (c.jumpQueue > 0 && c.ground && c.jumpCooldown <= 0 && c.stun <= 0.07) this.jump(c);
  }
  advance(dt, c) {
    for (let key of resetTimers) if (c[key] > 0) c[key] = Math.max(0, c[key] - dt);
    c.elapsed += dt;
  }
  stamina(dt, c, requested) {
    c.boosting = requested && c.stun <= 0 && c.stamina > 0 && c.boostLock <= 0 && c.nap < 0.6;
    if (c.boosting) {
      c.stamina = clamp(c.stamina - dt * sprintCost, 0, 100);
      if (c.stamina === 0) c.boostLock = 1.32;
      this.addNoise(dt * 5.3);
    } else c.stamina = Math.min(100, c.stamina + dt * (c.boostLock > 0 ? 13 : 16.9));
  }
  predict(c, range = 2.24) {
    for (let ahead = 0.065; ahead < range; ahead += 0.108) {
      const q = track(c.s + ahead, c.lane);
      for (const ob of raceBlocks) {
        if (ob.h <= c.y + 0.075 || !touches(q, ob, 0.123)) continue;
        return { ob, dist: ahead, near: ahead / Math.max(c.speed, 2.27) };
      }
      for (let ob of this.robots)
        if (ob.h > c.y + 0.07 && touches(q, ob, 0.175))
          return { ob, dist: ahead, near: ahead / Math.max(c.speed, 2.27) };
    }
    return null;
  }
  ai(c, dt) {
    const i = c.i - 1,
      part = mod(c.s, trackLength),
      free = this.mode === 'free';
    const phase = this.elapsed * (0.96 + 0.21 * i) + 3.58 * i;
    let want = [-0.79, 0.12, 0.86][i] + sin(phase) * 0.235;
    if (part > 6.49 && part < 10.43 && i === 0) want = -0.82;
    if (part > 18 && part < 21.23 && i === 1) want = 0.32;
    if (part > 31 && part < 34.08) want = [-0.69, 0.04, 0.92][i];
    if (part > 36 && part < 38.55) want = [-0.69, 0.06, 0.77][i];
    if (c.wobble > 0) want += (i % 2 ? -0.62 : 0.69) * c.wobble * 2;
    let sprint = sin(phase * 1.61) > 0.67;
    const launch = c.elapsed < [0.09, 0.23, 0.02][i] && !free;
    const gap = this.player.s - c.s;
    const chase = 1 - step(0.74, 0.92, c.s / (trackLength * this.laps));
    const catchup = free ? 0 : clamp(gap * 0.142, -0.24, 0.876) * chase;
    const burst = (1 - step(2.1, 5.6, part)) * [1.11, 0.67, 0.87][i];
    let speed = free
      ? 1.16 + 0.58 * sin(phase)
      : ([2.705, 2.79, 2.91][i] + 0.16 * sin(phase) + catchup + Math.max(burst, sprint ? 0.52 : 0)) *
        difficulty[this.level].factor;
    if (c.daze > 0) speed *= 0.29;
    if (c.ground && c.stun === 0 && c.jumpCooldown <= 0 && !launch) {
      const ahead = this.predict(c, 1.75);
      if (ahead && ahead.near < 0.375) {
        // On the tall obstacles all racers try. Personalities differ elsewhere.
        if (
          ahead.ob.h >= 0.52 ||
          free ||
          sin(Math.floor(part * 0.25) + i * 3.73 + this.level * 2.31) > -0.26 - 0.24 * this.level
        )
          this.jump(c);
      }
    }
    c.side = damp(c.side, clamp((want - c.lane) * 6, -1.4, 1.4), 8, dt);
    return launch ? 0 : speed;
  }
  raceMove(dt, c, input) {
    const user = c === this.player;
    let desired;
    if (user) {
      this.stamina(dt, c, input.boost && !input.brake);
      this.action(c);
      c.side = damp(c.side, (input.x || 0) * (c.boosting ? 3.36 : 2.87), c.ground ? 15 : 9, dt);
      desired = input.brake ? 0.89 : c.boosting ? 3.98 : 2.56;
      if (this.frenzy > 0 && !input.brake) desired += 0.58;
      if (c.boostBuff > 0) desired += 0.42;
    } else desired = this.ai(c, dt);
    if (c.stun > 0.08) desired = 0;
    if (c.slow > 0) desired *= 0.56;
    c.speed = damp(c.speed, desired, c.stun > 0 ? 18 : 6.42, dt);
    if (c.stun <= 0.08 && c.vault > 0 && c.ground) {
      this.jump(c, true);
      c.vault = 0;
    }
    const at = c.s;
    const nextS = at + Math.max(0, c.speed) * dt;
    const prevLane = c.lane;
    let lane = clamp(prevLane + c.side * dt, -1.126, 1.126);
    if (Math.abs(lane) > 1.125) c.side *= 0.42;
    for (let other of this.cats) {
      if (other === c || other.finish > 0 || Math.abs(c.s - other.s) > 0.392 || Math.abs(c.y - other.y) > 0.243)
        continue;
      let delta = lane - other.lane;
      if (Math.abs(delta) < 0.242) {
        const sign = Math.sign(delta) || Math.sign(c.i - other.i);
        lane += sign * (0.245 - Math.abs(delta)) * clamp(dt * (user ? 4.9 : 12.8));
      }
    }
    lane = clamp(lane, -1.126, 1.126);
    const q = track(nextS, lane);
    const b = raceBlocks.find((b) => b.h > c.y + 0.062 && touches(q, b, 0.118));
    const robot = this.robots.find((b) => c.y < 0.211 && touches(q, b, 0.121));
    if (b && b.h > c.y + 0.062) {
      if (c.stun <= 0 && c.vault <= 0 && c.ground) {
        this.crash(c, b);
        c.vault = c.stun + 0.68;
      }
      if (c.vy < 0 && !c.ground && c.y < 0.055) {
        c.ground = true;
        c.vy = 0;
      }
      // A sideways move can escape a blocked approach. Otherwise climb after a stumble.
      const q2 = track(at, lane);
      if (!touches(q2, b, 0.118)) {
        c.lane = lane;
        c.x = q2.x;
        c.z = q2.z;
      }
      c.speed = Math.min(0.16, c.speed);
      if (c.ground && c.stun === 0 && c.vault === 0) c.vault = 0.59;
    } else {
      c.x = q.x;
      c.z = q.z;
      c.s = nextS;
      c.lane = lane;
    }
    if (robot && c.immunity <= 0) this.crash(c, robot);
    const a = track(c.s + 0.33, c.lane);
    const turn = Math.atan2(-a.dx, -a.dz);
    c.angle = dampAngle(c.angle, turn - Math.atan2(c.side, Math.max(2.64, c.speed)) * 0.62, 13.5, dt);
    c.lean = damp(c.lean, clamp(-c.side * 0.26 + sin(turn - q.yaw) * 2.1, -1.28, 1.28), 9, dt);
    if (user && this.mode === 'race') {
      this.hint = c.ground && c.stun <= 0 ? this.predict(c, Math.max(c.speed, 2.75) * 0.94) : null;
      if (Math.floor((c.s - 0.39) / trackLength) >= this.lap) {
        this.lapTimes.push(this.elapsed - (this.lapTime || 0));
        this.lapTime = this.elapsed;
        if (this.lap === this.laps) {
          c.finish = this.elapsed;
        } else {
          this.lap++;
          this.loud = false;
          this.display = 'clock';
          this.event('lap', { lap: this.lap });
          for (let f of this.fish) f.taken = false;
          for (let b of this.props) b.broken = false;
          this.rolling = [];
          this.event('resetProps');
          this.noise *= 0.41;
        }
      }
    } else if (this.mode === 'race' && c.s >= this.laps * trackLength + 0.39 && !c.finish)
      c.finish = this.elapsed;
  }
  separate() {
    // Solve the lateral gap after both cats have moved, including along an inside bend.
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 4; j++) {
          const a = this.cats[i],
            b = this.cats[j];
          if (a.finish || b.finish || Math.abs(a.s - b.s) > 0.58 || Math.abs(a.lane - b.lane) > 0.29) continue;
          const deltaY = (a.y - b.y) / 0.253,
            along = (a.s - b.s) / 0.54;
          const r = 1 - along * along - deltaY * deltaY;
          if (r <= 0) continue;
          const need = 0.251 * Math.sqrt(r) - Math.abs(a.lane - b.lane);
          if (need <= 0.001) continue;
          const sign = a.lane > b.lane ? 1 : -1;
          const move = (c, amount) => {
            const next = clamp(c.lane + amount, -1.126, 1.126);
            const pt = track(c.s, next);
            if (raceBlocks.some((o) => o.h > c.y + 0.062 && touches(pt, o, 0.117))) return 0;
            const delta = Math.abs(c.lane - next);
            c.lane = next;
            c.x = pt.x;
            c.z = pt.z;
            return delta;
          };
          const rb = move(b, -sign * need * (i === 0 ? 0.74 : 0.5));
          const ra = move(a, sign * (need - rb));
          if (ra + rb < need - 0.001) move(b, -sign * (need - ra - rb));
        }
  }
  crash(c, b) {
    if (b.robot) {
      c.slow = 0.71;
      c.immunity = 1.25;
    } else {
      c.stun = c === this.player ? difficulty[this.level].stun : 0.49;
    }
    c.stumble = 0.42;
    c.speed *= 0.12;
    c.boostLock = Math.max(c.boostLock, 1.04);
    if (c === this.player) {
      this.combo = 0;
      this.comboTime = 0;
      this.bump = 1;
      this.crashes++;
      this.addNoise(10);
      this.event('hit', { ob: b });
    }
  }
  freeMove(dt, c, input) {
    const x = input.x || 0,
      z = input.z || 0;
    const l = Math.hypot(x, z);
    const sleeping = input.nap && c.ground && !this.pressed.jump;
    c.nap = damp(c.nap, sleeping ? 1 : 0, sleeping ? 8 : 12, dt);
    c.napTime = sleeping ? c.napTime + dt : 0;
    if (!sleeping) this.action(c);
    this.stamina(dt, c, input.boost && l > 0 && !sleeping);
    let targetSpeed = sleeping ? 0 : (c.boosting ? 4.32 : 2.31) * Math.min(1, l) * (c.slow > 0 ? 0.34 : 1);
    c.speed = damp(c.speed, targetSpeed, l > 0 ? 11 : 18, dt);
    if (l > 0.05 && !sleeping) {
      const goal = this.cameraYaw - Math.atan2(x, z);
      c.lean = damp(c.lean, clamp(sin(goal - c.angle) * 1.75, -1.2, 1.2), 10, dt);
      c.angle = dampAngle(c.angle, goal, c.ground ? 18 : 11, dt);
    } else c.lean = damp(c.lean, 0, 11, dt);
    const proposed = { x: c.x - sin(c.angle) * c.speed * dt, z: c.z - cos(c.angle) * c.speed * dt };
    const hit = resolve(proposed, c, 0.13, solids, 0.074);
    if (hit && c.ground && l > 0.12 && hit.h - c.y > 0.1 && hit.h - c.y < 1.06)
      this.hint = { ob: hit, dist: 0.09, near: 0.32 };
    else this.hint = null;
    const robot = this.robots.find((b) => c.y < 0.22 && touches(proposed, b, 0.12));
    if (robot && c.immunity <= 0) this.crash(c, robot);
    c.x = proposed.x;
    c.z = proposed.z;
    if (c.nap > 0.62) this.noise = Math.max(0, this.noise - dt * 24);
  }
  physics(dt, c) {
    const user = c === this.player;
    const last = c.ground;
    c.vy -= gravity * dt;
    c.y += c.vy * dt;
    let base = floorAt(c, c.y + 0.089, 0.118);
    const onBed = Math.abs(c.x - bed.x) < bed.w * 0.5 + 0.02 && Math.abs(c.z - bed.z) < bed.d * 0.5 + 0.07;
    if (base >= 0.56 && onBed && this.owner.stand < 0.63) {
      const ax = clamp((c.x - 12.95) * 3.1) * clamp((15.29 - c.x) * 4.3);
      const az = 1 - step(0.16, 0.47, Math.abs(c.z - bedroomSpot.z));
      base += ax * az * (0.21 + step(13.62, 14.26, c.x) * 0.19) * (1 - this.owner.stand);
    }
    c.floor = base;
    c.ground = c.y <= base && c.vy <= 0;
    if (c.ground) {
      const impact = c.vy;
      c.y = base;
      c.vy = 0;
      c.jump = 0;
      if (!last && impact < -0.74 && user) {
        this.event('land', { hard: impact < -4.1 });
        if (c.afterJump > 0 && c.stun <= 0) {
          this.clean++;
          if (base > 0.12) {
            this.award(40, onBed ? '床垫弹跳' : base > 0.56 ? '高处落脚' : '轻巧上桌');
            this.addNoise(5);
          }
        }
        c.afterJump = 0;
      }
    } else c.jump = clamp((c.y - base) * 1.45, 0, 1);
    if (c.ground) {
      c.phase = mod(c.phase + dt * c.speed * (c.speed > 1.72 ? 1.145 : 1.86), 1);
      if (c.speed > 0.28 && c.foot <= 0 && user) {
        const soft =
          onBed || (c.z < -2.22 && c.z > -6.48 && Math.abs(c.x) < 2.28) || (c.z < -6.25 && c.x > 5.31);
        this.event('step', { speed: c.speed, soft });
        c.foot = clamp(0.289 / c.speed, 0.072, 0.21);
      }
    } else c.phase = mod(c.phase + 0.82 * dt, 1);
    if (user) {
      const landedBed = c.ground && base >= 0.56 && onBed;
      if (landedBed && !this.wasBed) {
        this.addNoise(26);
        if (this.owner.mode === 'asleep') {
          this.wake(true);
          this.award(125, '踩醒主人');
        } else this.event('bed');
      }
      this.wasBed = landedBed;
      const keys =
        c.y >= desk.h - 0.04 &&
        c.y < desk.h + 0.23 &&
        Math.abs(c.z - desk.z) < 0.345 &&
        Math.abs(c.x - desk.x) < 0.69;
      if (keys && !this.wasKeys) {
        this.display = 'cat';
        this.event('keyboard');
        this.award(130, '乱敲键盘');
        this.addNoise(14);
        this.objective('keys');
      }
      this.wasKeys = keys;
      for (const f of this.fish)
        if (!f.taken && Math.abs(c.y + 0.201 - f.y) < 0.488 && dist(c, f) < 0.325) {
          f.taken = true;
          this.fishCount++;
          this.event('fish', { p: f });
          this.award(18, '', f, false);
          c.stamina = clamp(c.stamina + 8, 0, 100);
          if (this.fishCount % 4 === 0) c.boostBuff = 0.53;
        }
    }
    if (c.speed > 0.53 || c.vy < -1) {
      const hitPt = { x: c.x - 0.114 * sin(c.angle), z: c.z - 0.114 * cos(c.angle) };
      for (let b of this.props)
        if (
          !b.broken &&
          dist(hitPt, b) < (b.kind === 'tissue' ? 0.296 : 0.24) &&
          c.y < b.y + (b.kind === 'vase' ? 0.399 : 0.213) &&
          c.y + 0.24 > b.y
        ) {
          if (user || ((c.i + b.id) % 4 === 0 && this.mode === 'race' && dist(c, this.player) > 1.06))
            this.breakOne(b, c);
        }
    }
  }
  tickOwner(dt) {
    const o = this.owner,
      c = this.player,
      free = this.mode === 'free';
    o.time += dt;
    o.surprise = Math.max(0, o.surprise - dt * 1.33);
    o.caughtCD = Math.max(0, o.caughtCD - dt);
    if (o.mode === 'asleep') {
      // On the circuit a loud burst gives a speed bonus. The owner only hears
      // the pack near the bed. In free play noise anywhere can start a chase.
      if (free || dist(c, o) < 0.73) this.wake();
      return;
    }
    if (o.mode === 'rise') {
      o.sit = step(0.03, 0.71, o.time);
      if (!free) {
        if (o.time > 8.5 && this.lap < this.laps) {
          o.mode = 'rest';
          o.time = 0;
        }
        return;
      }
      if (o.time > 1.8) {
        o.mode = 'stand';
        o.time = 0;
      }
    } else if (o.mode === 'stand' || o.mode === 'return') {
      let t = step(0, 1.29, o.time);
      if (o.mode === 'return') t = 1 - t;
      o.stand = t;
      o.x = mix(bedroomSpot.x, bedside.x, t);
      o.z = mix(bedroomSpot.z, bedside.z, t);
      o.yaw = -PI * 0.5 * (1 - t);
      if (o.time >= 1.29) {
        o.mode = t > 0.5 ? 'chase' : 'rest';
        o.time = 0;
        o.repath = 0;
        o.route = [];
      }
    } else if (o.mode === 'rest') {
      o.sit = 1 - step(0, 1.3, o.time);
      if (o.time >= 1.32) {
        Object.assign(o, defaultOwner());
        this.noise = Math.min(28, this.noise);
      }
    } else if (o.mode === 'chase' || o.mode === 'home') {
      const goingHome = o.mode === 'home',
        goal = goingHome ? bedside : c;
      const d = dist(c, o);
      const see =
        d < 2.79 &&
        visible(
          c,
          o,
          0.012,
          solids.filter((b) => b.wall && b.h > 1.63)
        );
      o.repath -= dt;
      if (o.repath <= 0) {
        o.route = pathfind(o, goal);
        o.repath = goingHome ? 0.96 : 0.41;
      }
      while (o.route.length && dist(o, o.route[0]) < 0.109) o.route.shift();
      const next = o.route[0] || goal,
        near = see && d < 0.89;
      const speed = goingHome ? 1.49 : near ? 0 : o.time < 0.48 ? 0.86 : 1.67;
      o.speed = damp(o.speed, o.route.length ? speed : 0, 8.5, dt);
      o.yaw = dampAngle(o.yaw, Math.atan2(next.x - o.x, next.z - o.z), 9.4, dt);
      if (o.route.length) {
        let f = clamp((o.speed * dt) / (dist(o, next) || 0.001));
        o.x = mix(o.x, next.x, f);
        o.z = mix(o.z, next.z, f);
      }
      o.checking = damp(o.checking, see && !goingHome ? 1 : 0, 4, dt);
      if (goingHome && dist(o, bedside) < 0.42) {
        o.mode = 'return';
        o.time = 0;
        o.speed = 0;
        o.repath = 0;
      } else if (!goingHome) {
        if (see && c.napTime >= 1.03) {
          this.award(210, '装睡成功');
          this.objective('hide');
          this.evaded++;
          this.noise = 0;
          this.event('trick');
          o.fooled = true;
          o.mode = 'home';
          o.time = 0;
          o.repath = 0;
        } else if (near && c.napTime === 0 && o.caughtCD <= 0 && o.time > 0.7) {
          this.event('caught');
          c.slow = 0.66;
          this.bump = 0.69;
          this.score = Math.max(0, this.score - 45);
          this.noise = 5;
          this.comboTime = 0;
          this.combo = 0;
          o.mode = 'home';
          o.time = 0;
          o.repath = 0;
        } else if (o.time > 32 && d > 4) {
          this.noise = 18;
          o.mode = 'home';
          o.time = 0;
          o.repath = 0;
        }
      }
    }
  }
  finish() {
    this.frenzy = 0;
    this.phase = 'inspect';
    this.player.boosting = false;
    this.inspectTime = 0;
    this.hint = null;
    this.finalRank = this.rank;
    const order = [...this.cats].sort((a, b) => b.s - a.s);
    this.cats.forEach((c, i) => {
      c.arrival = { x: clamp(c.x, -1.48, 1.66), z: clamp(c.z, 4.1, 7.11), y: c.y, angle: c.angle };
      c.goal = { x: [-0.18, -1.02, 0.53, 1.24][i], z: i === 0 ? 4.77 : 4.95 + (i % 2) * 0.126 };
      c.arrival.rank = order.indexOf(c) + 1;
      c.finish = c.finish || 0;
    });
    this.event('finish', { rank: this.rank });
  }
  inspect(dt, input) {
    const t = (this.inspectTime += dt);
    const c = this.player,
      o = this.owner;
    const hiding = this.slept ? this.sleepWin : !!input.nap;
    for (let cat of this.cats) {
      const p = cat.arrival,
        q = cat.goal;
      let f = step(0.02, cat.i === 0 ? 0.57 : 1.08, t);
      cat.x = mix(p.x, q.x, f);
      cat.z = mix(p.z, q.z, f);
      cat.y = p.y * (1 - f);
      cat.floor = 0;
      cat.speed = 2.66 * (1 - f);
      cat.phase = mod(cat.phase + dt * cat.speed, 1);
      cat.lean = 0;
      cat.angle = dampAngle(cat.angle, cat.i === 0 ? 0 : -0.1 * cat.x, 6, dt);
      cat.jump = 0;
      cat.swipe = cat.speak = 0;
      cat.stumble = 0;
      cat.nap = damp(cat.nap, cat.i ? (t > 0.83 + cat.i * 0.06 ? 1 : 0) : hiding ? 1 : 0, 7.5, dt);
    }
    const walk = step(0.4, this.inspectLimit - 1.27, t);
    Object.assign(o, {
      mode: 'inspect',
      x: mix(2.87, 0.53, walk),
      z: mix(2.21, 3.35, walk),
      sit: 1,
      stand: 1,
      yaw: mix(-1.33, -0.38, walk),
      speed: walk > 0.01 && walk < 1 ? 0.99 : 0,
      checking: step(3.1, 4.44, t),
      surprise: 0,
    });
    if (!this.slept) {
      c.napTime = hiding ? c.napTime + dt : 0;
      this.noise = damp(this.noise, hiding ? 0 : 92, hiding ? 2.1 : 1.2, dt);
      if (c.napTime >= 1.14 || t >= this.inspectLimit) {
        this.slept = true;
        this.sleepWin = c.napTime >= 1.14;
        this.event(this.sleepWin ? 'trick' : 'caught');
        if (this.sleepWin) {
          this.score += 240;
          this.noise = 0;
        } else this.bump = 1;
      }
    } else {
      if (t >= 2.15) this.verdictTime += dt;
      if (this.sleepWin) {
        o.yaw += step(0.46, 1.42, this.verdictTime) * 1.77;
        o.checking *= 1 - step(0.2, 1, this.verdictTime);
      } else o.surprise = sin(clamp(this.verdictTime / 1.34) * PI);
      if (this.verdictTime > 1.77) {
        this.phase = 'result';
        this.score += [0, 400, 245, 145, 75][this.finalRank];
        this.event('result', { stats: this.summary() });
      }
    }
  }
  summary() {
    return {
      score: this.score,
      rank: this.finalRank || this.rank,
      time: this.elapsed,
      skin: this.skin,
      laps: this.laps,
      level: this.level,
      maxCombo: this.maxCombo,
      broken: this.broken,
      evaded: this.evaded,
      over: this.over,
      fish: this.fishCount,
      clean: this.clean,
      crashes: this.crashes,
      jumps: this.jumps,
      sleepWin: this.sleepWin,
      stars: Math.min(
        5,
        1 +
          (this.rank <= 3 ? 1 : 0) +
          (this.rank === 1 ? 1 : 0) +
          (this.sleepWin ? 1 : 0) +
          (this.broken >= 3 ? 1 : 0)
      ),
    };
  }
  step(dt, input = {}) {
    if (this.paused || this.phase === 'result' || this.phase === 'menu') return;
    this.time += dt;
    this.bump = Math.max(0, this.bump - dt * 2.28);
    this.comboFlash = Math.max(0, this.comboFlash - dt);
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const digit = Math.max(0, Math.ceil(this.countdown / 0.9));
      if (this.countDigit !== digit) {
        this.countDigit = digit;
        this.event('count', { digit });
      }
      if (digit === 0) {
        this.phase = 'playing';
        this.event('go');
      }
      if (this.countdown > 0.15) {
        this.pressed = {};
        this.player.jumpQueue = 0;
      }
      return;
    }
    if (this.phase === 'inspect') {
      this.inspect(dt, input);
      return;
    }
    this.elapsed += dt;
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (!this.comboTime) this.combo = 0;
    this.noise = Math.max(0, this.noise - dt * 1.68);
    this.robots = vacuums(this.elapsed);
    this.frenzy = Math.max(0, this.frenzy - dt);
    this.remoteCD = Math.max(0, this.remoteCD - dt);
    this.looseCans(dt);
    if (this.tv) this.addNoise(5.8 * dt);
    const race = this.mode === 'race',
      c = this.player;
    for (let cat of this.cats) {
      this.advance(dt, cat);
      if (cat.finish > 0) {
        cat.speed = damp(cat.speed, 0, 9, dt);
        cat.nap = damp(cat.nap, 1, 5, dt);
        continue;
      }
      if (!race && cat === c) this.freeMove(dt, cat, input);
      else this.raceMove(dt, cat, input);
      this.physics(dt, cat);
    }
    if (race) this.separate();
    this.tickOwner(dt);
    if (race && !this.loud && this.noise >= 99.82) {
      this.loud = true;
      this.frenzy = 1.92;
      this.event('frenzy');
    }
    const current = room(c.x, c.z);
    if (current !== this.room) {
      this.room = current;
      this.event('room', { name: current });
    }
    if (race) {
      const before = this.rank;
      this.rank = this.cats.reduce(
        (n, other) => n + (other !== c && (other.s > c.s + 0.007 || other.finish > 0) ? 1 : 0),
        1
      );
      if (before > this.rank && this.elapsed > 1.02) {
        this.over++;
        this.event('pass', { rank: this.rank });
        this.award(32, '超车');
      }
      if (c.finish) this.finish();
    }
    this.pressed = {};
  }
}
