import { surfaceAt } from './surfaces.js';
import { Dynamics } from './rigid.js';
import { callCompanion, watchNearby, wander } from './curiosity.js';
import { clearReach, palmContact, resolveActors, supportHeight, slideCat, barrier } from './contacts.js';
import { HumanPose, leaveBed, sleepPoint, standPoint, stepToward } from './human.js';
import { flightPose, pawAt, strideLength, swipeDuration } from './gait.js';
import { PI, clamp, mix, step, damp, dampAngle, dist, mod, sin, cos, rng, angleDiff } from './math.js';
import {
  start,
  mapId,
  course,
  selectMap,
  raceBlocks,
  bed,
  desk,
  track,
  trackLength,
  solids,
  touches,
  floorAt,
  breakables,
  vacuums,
  moveVacuums,
  headroom,
  room,
} from './level.js';
import { pathfind, visible } from './navigation.js';

export const propNames = {
  tin: '罐头',
  vase: '花瓶',
  tissue: '纸巾盒',
  plates: '盘子',
  mug: '马克杯',
  teapot: '茶壶',
  apple: '苹果',
  ball: '足球',
  football: '橄榄球',
  pencils: '笔筒',
  basket: '藤篮',
  radio: '收音机',
  cup: '茶杯',
  slender: '花器',
};
export const difficulty = [
  { title: '悠闲', factor: 0.91, stun: 0.32 },
  { title: '标准', factor: 1, stun: 0.49 },
  { title: '狂飙', factor: 1.14, stun: 0.62 },
];
const lanes = [-0.13, -0.91, 0.406, 0.986];
const sprintCost = 29,
  gravity = 13.8,
  jumpSpeed = 5.25;
const resetTimers = [
  'land',
  'contact',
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
  'listen',
  'rest',
  'afterJump',
  'boostLock',
  'foot',
];
const toes = {};
const closeToBed = (p) => touches(p, bed, 0.41);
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
    attention: 0,
    lift: 0,
    reply: 0,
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
  if (mode === 'free') {
    const extra = course.extraFish.map(([x, z, y]) => ({ x, z, y, taken: false }));
    if (!mapId) return [...extra, ...freeFish.map(([x, z, y]) => ({ x, z, y, taken: false }))];
    for (let s = 1.86; s < trackLength; s += 3.84) extra.push(fishAt(s, 0.76 * sin(s * 0.376)));
    return extra;
  }
  if (mapId) {
    const out = [];
    for (let s = 2.4; s < trackLength - 1.54; s += 1.463) {
      const center = track(s);
      const crossing = dist(center, bed) < 1.99 || dist(center, desk) < 1.81;
      const wave = 0.746 * sin(s * (mapId === 3 ? 0.371 : 0.42) + mapId);
      const f = fishAt(s, crossing ? 0.06 : wave);
      if (dist(center, bed) < 1.23) f.y = bed.h + 0.514;
      out.push(f);
    }
    return out;
  }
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
    ...sleepPoint(bed),
    yaw: -PI * 0.5,
    sit: 0,
    stand: 0,
    speed: 0,
    cycle: 0,
    turning: 0,
    motion: 0,
    recoil: 0,
    crouch: 0,
    yawRate: 0,
    fooled: false,
    checking: 0,
    observed: 0,
    observe: 0,
    gesture: 0,
    arm: 1,
    reach: 0,
    hold: 0,
    lastSeen: null,
    surprise: 0,
    mode: 'asleep',
    time: 0,
    route: [],
    repath: 0,
    caughtCD: 0,
  };
}
export const resident = () => (mapId === 3 ? '老师' : '主人');
export const taskList = [
  { key: 'smash', title: '打翻 5 件物品', total: 5, tip: '冲过去，或在旁边挥爪' },
  {
    key: 'keys',
    title: '踩上电脑键盘',
    total: 1,
    get tip() {
      return room(desk.x, desk.z) + '的电脑桌';
    },
  },
  {
    key: 'wake',
    get title() {
      return '逗醒熟睡的' + resident();
    },
    total: 1,
    get tip() {
      return '在' + room(bed.x, bed.z) + '跳上床，或在床边喵叫';
    },
  },
  {
    key: 'hide',
    get title() {
      return '在' + resident() + '面前装睡';
    },
    total: 1,
    get tip() {
      return '等' + resident() + '靠近，按住装睡';
    },
  },
];

export class Game {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.reset('menu', 0);
  }
  reset(mode, skin = 0, laps = 1, level = 1, map = mapId) {
    selectMap(map);
    this.map = mapId;
    this.bedside = standPoint(bed);
    this.opaque = solids.filter((b) => b.h > 1.317);
    this.partitions = this.opaque.filter((b) => b.wall);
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
    this.person = new HumanPose().solve(this.owner, bed, 0, this.player);
    if (mode === 'free') {
      this.cats.slice(1).forEach((c, i) => {
        c.s = 9 + i * 14;
        c.lane = [-0.92, 0.31, 0.91][i];
        const p = track(c.s, c.lane);
        Object.assign(c, { x: p.x, z: p.z, angle: p.yaw, y: floorAt(p, 1.22) });
      });
    }
    this.origins = breakables;
    this.props = breakables.map((p) => ({ ...p }));
    this.robots = vacuums(0);
    this.dynamics = new Dynamics(this);
    this.fish = treats(mode);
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
    this.staged = false;
    this.finishTime = 0;
    this.transition = 0;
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
  credit(b, c, byPaw) {
    const me = c === this.player;
    this.event('break', { prop: b, angle: b.angle, me, byPaw });
    if (me && !b.scored) {
      b.scored = true;
      this.broken++;
      this.objective('smash');
      this.award(byPaw ? 85 : 60, propNames[b.kind], b);
      this.addNoise(b.kind === 'vase' || b.kind === 'plates' ? 21 : 12);
      c.stamina = Math.min(100, c.stamina + 6);
      c.boostBuff = Math.max(c.boostBuff, 0.18);
    }
  }
  swipe(c) {
    c.swipe = swipeDuration;
    this.event('swipe');
    this.addNoise(5);
  }
  strike(c) {
    const progress = 1 - c.swipe / swipeDuration;
    if (progress < 0.163 || progress > 0.612) return;
    const target = pawAt(c, 0, toes);
    for (const b of this.props) this.dynamics.touch(c, b, target);
    for (let cat of this.cats.slice(1)) {
      if (
        dist(cat, target) < 0.307 &&
        target.y >= cat.y - 0.02 &&
        target.y < cat.y + 0.412 &&
        cat.immunity <= 0 &&
        visible(c, cat, 0.012, this.opaque)
      ) {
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
      dist(target, course.remote) < 0.177 &&
      Math.abs(target.y - course.table.h - 0.026) < 0.094
    ) {
      this.tv = !this.tv;
      this.remoteCD = 0.83;
      this.event('tv', { on: this.tv });
      if (this.tv) {
        this.addNoise(37);
        this.award(135, mapId === 3 ? '打开投影' : '打开电视');
      }
    }
    this.tease(target, 0.231);
  }
  meow(c) {
    c.speak = 0.87;
    this.addNoise(14);
    this.event('meow', { skin: c.id });
    this.tease(c, 3.26);
    if (this.mode === 'free') {
      callCompanion(this);
      return;
    }
    for (let cat of this.cats.slice(1))
      if (dist(c, cat) < 1.76 && cat.immunity <= 0) {
        cat.wobble = 0.58;
        cat.immunity = 1.42;
      }
  }
  tease(c, r) {
    const o = this.owner;
    if (o.caughtCD > 0) return;
    const nearBody =
      r > 1
        ? this.person.joints.some((j) => dist(j, c) < r && Math.abs(j.y - c.y - 0.22) < r)
        : this.person.capsules.some(({ a, b, radius }) => {
            const dx = b.x - a.x,
              dy = b.y - a.y,
              dz = b.z - a.z;
            const q = clamp(
              ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) /
                (dx * dx + dy * dy + dz * dz + 0.00001)
            );
            return Math.hypot(c.x - a.x - q * dx, c.y - a.y - q * dy, c.z - a.z - q * dz) < radius + 0.077;
          });
    if (
      (nearBody || (r > 2 && o.mode === 'asleep' && closeToBed(c))) &&
      visible(c, o, 0.021, this.partitions)
    ) {
      this.award(100, o.mode === 'asleep' ? '叫早服务' : '逗' + resident());
      this.wake(true);
      o.surprise = 1;
      o.checking = Math.max(o.checking, 0.1);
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
      const ob = barrier(c, q, raceBlocks, q.yaw, 0.006) || barrier(c, q, this.robots, q.yaw, 0.032);
      if (ob) return { ob, dist: ahead, near: ahead / Math.max(c.speed, 2.27) };
    }
    return null;
  }
  ai(c, dt) {
    const i = c.i - 1,
      part = mod(c.s, trackLength),
      free = this.mode === 'free';
    const phase = this.elapsed * (0.96 + 0.21 * i) + 3.58 * i;
    let want = [-0.79, 0.12, 0.86][i] + sin(phase) * 0.235;
    if (mapId) {
      // Keep room for the other runners where each course crosses a sill.
      const p = track(part);
      if (dist(p, bed) < 2.5 || dist(p, desk) < 2.45) want = [-0.864, 0.05, 0.856][i];
      else want += 0.117 * sin(0.463 * part + i);
    } else {
      if (part > 6.49 && part < 10.43 && i === 0) want = -0.82;
      if (part > 18 && part < 21.23 && i === 1) want = 0.32;
      if (part > 31 && part < 34.08) want = [-0.69, 0.04, 0.92][i];
      if (part > 36 && part < 38.55) want = [-0.69, 0.06, 0.77][i];
    }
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
      const ahead = free && (c.rest > 0 || c.listen > 0) ? null : this.predict(c, 1.75);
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
    if (free) return wander(this, c, want, speed, dt);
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
      if (
        other === c ||
        other.finish > 0 ||
        Math.abs(c.s - other.s) > 0.392 ||
        Math.abs(c.y - other.y) > 0.243
      )
        continue;
      let delta = lane - other.lane;
      if (Math.abs(delta) < 0.242) {
        const sign = Math.sign(delta) || Math.sign(c.i - other.i);
        lane += sign * (0.245 - Math.abs(delta)) * clamp(dt * (user ? 4.9 : 12.8));
      }
    }
    lane = clamp(lane, -1.126, 1.126);
    const q = track(nextS, lane);
    const b = barrier(c, q, raceBlocks);
    const robot = barrier(c, q, this.robots);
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
      if (!barrier(c, q2, raceBlocks)) {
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
          this.dynamics.reset();
          this.event('resetProps');
          this.noise *= 0.41;
        }
      }
    } else if (this.mode === 'race' && c.s >= this.laps * trackLength + 0.39 && !c.finish)
      c.finish = this.elapsed;
  }
  crash(c, b) {
    if (b.robot) {
      c.slow = 0.65;
      c.immunity = 1.25;
      b.pause = 0.23;
      // Reflex hop. A runner can clear the low housing after stumbling,
      // then rest on its deck without retriggering the bumper.
      if (c.ground && c.nap < 0.25 && c.speed > 0.5) {
        c.ground = false;
        c.vy = 2.494;
        c.afterJump = 0;
      }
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
    const deck = this.robots[c.ride];
    c.carriedX = deck && c.ground ? deck.vx * dt : 0;
    c.carriedZ = deck && c.ground ? deck.vz * dt : 0;
    const proposed = {
      x: c.x + c.carriedX - sin(c.angle) * c.speed * dt,
      z: c.z + c.carriedZ - cos(c.angle) * c.speed * dt,
    };
    const hit = slideCat(proposed, c);
    if (hit && c.ground && l > 0.12 && hit.h - c.y > 0.1 && hit.h - c.y < 1.06)
      this.hint = { ob: hit, dist: 0.09, near: 0.32 };
    else this.hint = null;
    const robot = barrier(c, proposed, this.robots);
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
    const vertical = c.vy;
    if (c.y > 1.98) {
      const top = headroom(c) - 0.508;
      if (c.y > top) {
        c.y = top;
        c.vy = Math.min(c.vy, -0.376);
        c.stumble = Math.max(c.stumble, 0.134);
      }
    }
    let base = floorAt(c, Math.min(2.47, c.y + 0.089), 0.118);
    const onBed = Math.abs(c.x - bed.x) < bed.w * 0.5 + 0.02 && Math.abs(c.z - bed.z) < bed.d * 0.5 + 0.07;
    base = supportHeight(this, c, base);
    c.floor = base;
    if (c.y < base && c.vy > 0 && base < 0.245) c.y = base;
    c.ground = c.y <= base && c.vy <= 0;
    if (c.ground) {
      const impact = c.vy;
      c.y = base;
      c.vy = 0;
      c.jump = 0;
      if (!last) c.land = clamp(-impact * 0.039, 0, 0.202);
      if (!last && impact < -0.74 && user) {
        this.event('land', { hard: impact < -4.1, surface: surfaceAt(c, base) });
        if (c.afterJump > 0 && c.stun <= 0) {
          this.clean++;
          if (base > 0.12) {
            this.award(40, onBed ? '床垫弹跳' : base > 0.56 ? '高处落脚' : '轻巧上桌');
            this.addNoise(5);
          }
        }
        c.afterJump = 0;
      }
    } else flightPose(c, dt, gravity);
    if (user) {
      const landedBed = c.ground && base >= bed.h - 0.012 && onBed;
      if (landedBed && !this.wasBed) {
        this.addNoise(26);
        if (this.owner.mode === 'asleep') {
          this.wake(true);
          this.award(125, '踩醒' + resident());
        } else this.event('bed');
      }
      this.wasBed = landedBed;
      let keys = false;
      if (
        c.y >= desk.h - 0.04 &&
        c.y < desk.h + 0.104 &&
        Math.abs(c.z - desk.z) < 0.562 &&
        Math.abs(c.x - desk.x) < 0.793
      ) {
        for (let leg = 0; leg < 4; leg++) {
          const p = pawAt(c, leg, toes);
          if (
            p.y < desk.h + 0.106 &&
            Math.abs(p.x - desk.x - 0.02) < 0.395 &&
            Math.abs(p.z - desk.z - 0.016) < 0.168
          ) {
            keys = true;
            break;
          }
        }
      }
      if (c.swipe > 0) this.strike(c);
      if (keys && !this.wasKeys) {
        this.display = 'cat';
        this.event('keyboard');
        this.award(130, '乱敲键盘');
        this.addNoise(14);
        this.objective('keys');
      }
      this.wasKeys =
        keys ||
        (this.wasKeys &&
          Math.abs(c.z - desk.z) < 0.403 &&
          Math.abs(c.x - desk.x) < 0.54 &&
          c.y < desk.h + 0.24);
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
    if (c.speed > 0.061 || vertical < -0.86 || this.dynamics.active) {
      for (const b of this.props) this.dynamics.touch(c, b, false, vertical);
    }
  }
  footfalls() {
    // The rising edge of the contact bit matches the rendered stance.
    // Count a diagonal pair as one beat, and suppress steps against walls.
    for (const c of this.cats) {
      const me = c === this.player;
      if (!c.ground || c.finish || c.travel < 0.19 || c.nap > 0.22 || (!me && dist(c, this.player) > 3.85)) {
        c.paws = 0;
        continue;
      }
      let mask = 0;
      for (let leg = 0; leg < 4; leg++) if (pawAt(c, leg, toes).contact) mask |= 1 << leg;
      const landing = mask & ~(c.paws || 0);
      c.paws = mask;
      if (!landing || c.foot > 0) continue;
      const surface = surfaceAt(c, c.floor);
      this.event('step', { p: c, speed: c.travel, me, surface, rear: !(landing & 3) });
      c.foot = me ? 0.053 : 0.117;
    }
  }
  solvePerson(dt) {
    const o = this.owner;
    // Navigation may finish a segment in a single tick. Ease out the
    // stride that was already in flight and let the other foot take weight.
    const gait = (o.gait ??= { motion: o.motion, yawRate: o.yawRate || 0, speed: o.speed });
    gait.motion = damp(gait.motion, o.motion, 13.9, dt);
    gait.yawRate = damp(gait.yawRate, o.yawRate || 0, 18, dt);
    gait.turning = Math.abs(gait.yawRate);
    gait.speed = Math.max(gait.motion, 0.161 * gait.turning);
    const stride = mix(1.441, 2.91, step(1.85, 3.39, gait.speed));
    const spin = step(0.153, 3.89, gait.turning);
    const shuffle = 1.046 * step(0.017, 0.348, gait.speed) * (1 - step(0.657, 1.217, gait.speed));
    const hz = Math.max(gait.speed / stride, spin * 1.416, shuffle);
    gait.hz = o.hz = hz;
    gait.cycle = o.cycle = mod(o.cycle + hz * dt, 1);
    o.recoil = Math.max(0, o.recoil - dt * 3.16);
    const flex =
      o.stand > 0.985
        ? o.checking *
          (o.mode === 'inspect'
            ? 1
            : o.mode === 'home' && o.time < o.observe
              ? 0.93
              : 0.598 + 0.397 * step(0, 0.25, o.reach)) *
          (1 - step(0.077, 0.74, o.motion)) *
          (1 - step(0.9, 3.64, o.turning))
        : 0;
    o.crouch = damp(o.crouch || 0, flex, flex > o.crouch ? 5.57 : 7.73, dt);
    this.person.solve(o, bed, this.time, this.player);
    this.dynamics.feet(o, this.person.feet, dt);
    for (const f of this.person.feet) {
      const low = f.height < 0.014;
      if (low && !f.down && o.stand > 0.85 && o.speed > 0.083 && dist(o, this.player) < 10.5) {
        this.event('shoe', { p: f.center, speed: o.speed, surface: surfaceAt(f.center) });
      }
      f.down = low || (f.height < 0.028 && f.down);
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
      o.sit = step(0.08, 1.06, o.time);
      if (!free) {
        if (o.time > 8.5 && this.lap < this.laps) {
          o.mode = 'rest';
          o.time = 0;
        }
        return;
      }
      if (o.time > 1.54) {
        o.mode = 'stand';
        o.time = 0;
      }
    } else if (o.mode === 'stand' || o.mode === 'return') {
      let t = clamp(o.time / 1.88);
      if (o.mode === 'return') t = 1 - t;
      leaveBed(o, bed, t);
      if (o.time >= 1.88) {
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
        goal = goingHome ? this.bedside : c;
      const d = dist(c, o);
      // On recognising the cat, finish braking, look down and recover balance
      // before setting off. Keep looking at the spot even if the cat bolts.
      if (goingHome && o.time < o.observe) {
        stepToward(o, o.route[0] || o, dt, 0, null, o.lastSeen);
        const hold = 1 - step(o.observe - 0.54, o.observe - 0.12, o.time);
        o.checking = damp(o.checking, hold, 10, dt);
        o.gesture = o.hold * (1 - step(0.096, 0.578, o.time));
        return;
      }
      const toCat = angleDiff(o.yaw, Math.atan2(c.x - o.x, c.z - o.z));
      const see = d < 3.712 && (d < 1.13 || Math.abs(toCat) < 1.82) && visible(c, o, 0.019, this.opaque);
      o.repath -= dt;
      if (o.repath <= 0) {
        o.route = pathfind(o, goal);
        if (goingHome && o.route.length && dist(o.route[o.route.length - 1], goal) < 0.447) {
          // The final grid cell can be just beyond the bedside. Stop at
          // the actual foot mark to avoid a needless turn back to that cell.
          const from = o.route[o.route.length - 2] || o;
          if (visible(from, goal, 0.236)) o.route[o.route.length - 1] = goal;
          else o.route.push(goal);
        }
        o.repath = goingHome ? 0.87 : 0.312;
      }
      while (o.route.length > 1 && dist(o, o.route[0]) < 0.093) o.route.shift();
      const next = o.route[0] || o;
      const near = see && d < 0.693;
      let wanted = goingHome ? 1.442 : near ? 0 : 1.902 + 0.481 * step(3.5, 8.16, d);
      if (!goingHome) wanted *= 0.762 + 0.238 * step(0.06, 0.548, o.time);
      if (!goingHome && see) wanted *= step(0.489, 1.521, d);
      const settle = goingHome && dist(o, this.bedside) < 0.027;
      if (settle || !o.route.length) wanted = 0;
      const face = goingHome ? { x: this.bedside.x, z: this.bedside.z + 1 } : c;
      stepToward(o, next, dt, wanted, o.route[1], face);
      o.checking = damp(o.checking, see && !goingHome ? 1 : 0, 4.81, dt);
      if (settle && Math.abs(angleDiff(o.yaw, 0)) < 0.042 && o.speed < 0.112) {
        o.mode = 'return';
        o.time = 0;
        o.speed = 0;
        o.motion = 0;
        o.turning = 0;
        o.repath = 0;
      } else if (!goingHome) {
        o.observed = see && c.napTime > 0.424 ? o.observed + dt : 0;
        const fooled = see && c.napTime >= 1.03 && (d < 1.69 || o.observed > 1.19);
        // Brake, turn and lower a hand. A last-second sidestep, meow or
        // nap can still interrupt the attempt until the fingers make contact.
        const attempt =
          see &&
          d < 0.824 &&
          Math.abs(toCat) < 0.481 &&
          o.speed < 0.435 &&
          c.napTime === 0 &&
          o.caughtCD <= 0 &&
          o.time > 0.153 &&
          clearReach(o, c);
        if (attempt && o.reach === 0) {
          o.arm = sin(toCat) > 0 ? 1 : -1;
          o.lastSeen = { x: c.x, y: c.y, z: c.z };
        }
        o.reach = clamp(o.reach + (attempt ? dt : -dt * 1.52), 0, 1.026);
        o.gesture = step(0.097, 0.637, o.reach);
        if (attempt) {
          const spot = o.lastSeen;
          const aim = 1 - step(0.241, 0.587, o.reach);
          spot.x = damp(spot.x, c.x, aim * 14, dt);
          spot.y = damp(spot.y, c.y, aim * 14, dt);
          spot.z = damp(spot.z, c.z, aim * 14, dt);
          if (o.reach >= 1.026) o.caughtCD = 1.164;
        }
        if (fooled) {
          o.lastSeen = { x: c.x, y: c.y, z: c.z };
          o.reach = 0;
          o.observe = 1.306;
          o.hold = o.gesture;
          this.award(210, '装睡成功');
          this.objective('hide');
          this.evaded++;
          this.noise = 0;
          this.event('trick');
          o.fooled = true;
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
  tryCatch() {
    const o = this.owner,
      c = this.player;
    if (
      o.mode !== 'chase' ||
      o.caughtCD > 0 ||
      o.gesture < 0.33 ||
      c.napTime > 0 ||
      !palmContact(this.person, o.arm, c)
    )
      return;
    this.event('caught');
    c.slow = 0.66;
    c.stumble = Math.max(0.273, c.stumble);
    this.bump = 0.69;
    this.score = Math.max(0, this.score - 45);
    this.noise = 5;
    this.comboTime = this.combo = 0;
    o.reach = 0;
    o.observe = 0.965;
    o.hold = o.gesture;
    o.mode = 'home';
    o.time = 0;
    o.repath = 0;
  }
  finish() {
    this.frenzy = 0;
    this.phase = 'inspect';
    this.player.boosting = false;
    this.inspectTime = 0;
    this.hint = null;
    this.finalRank = this.rank;
    this.event('finish', { rank: this.rank });
  }
  coast(cat, dt) {
    // Keep moving beyond the line with a real landing if the cat jumped.
    const v = cat.speed;
    cat.speed = damp(v, 0, 5.931, dt);
    const delta = (v + cat.speed) * 0.5 * dt;
    cat.z -= delta;
    cat.angle = dampAngle(cat.angle, 0, 9, dt);
    cat.lean = damp(cat.lean, 0, 7.81, dt);
    cat.phase = mod(cat.phase + delta / strideLength(cat.speed), 1);
    cat.travel = cat.speed;
    if (!cat.ground) {
      cat.vy -= gravity * dt;
      cat.y = Math.max(0, cat.y + cat.vy * dt);
      cat.ground = cat.y === 0;
      cat.jump = clamp(cat.y * 1.57);
      if (cat.ground) {
        cat.vy = 0;
        cat.land = 0.18;
      }
    }
    if (cat.speed < 0.17 && cat.ground && cat !== this.player) cat.nap = damp(cat.nap, 1, 4.3, dt);
  }
  gather() {
    // A cut to a few moments later. All runners have arrived, with the
    // camera on the opposite side of the room from the approaching human.
    this.staged = true;
    const stages = [
      [1.974, 0.384, 0.084],
      [-1.778, 0.359, -0.25],
      [1.899, 0.136, 0.223],
      [1.561, 0.31, 0.196],
    ];
    const [x, z, goal] = stages[this.map];
    this.inspectionSpot = { x: goal, z: 3.13 };
    const route = pathfind({ x, z }, this.inspectionSpot);
    if (route.length && dist(route[route.length - 1], this.inspectionSpot) < 0.362)
      route[route.length - 1] = this.inspectionSpot;
    const next = route[0] || this.inspectionSpot;
    Object.assign(this.owner, {
      mode: 'inspect',
      x,
      z,
      sit: 1,
      stand: 1,
      yaw: Math.atan2(next.x - x, next.z - z),
      speed: 1.065,
      motion: 1.065,
      turning: 0,
      checking: 0,
      surprise: 0,
      recoil: 0,
      route,
    });
    this.cats.forEach((cat, i) => {
      const x = [-0.159, -0.795, 0.413, 0.982][i];
      const z = i === 0 ? 4.569 : 4.715 + 0.115 * (i % 2);
      const length = i === 0 ? 0.112 : cat.finish ? 0.138 : 0.53 + 0.171 * i;
      const duration = i === 0 ? 0.426 : 0.57 + i * 0.141;
      Object.assign(cat, {
        x,
        z: z + length,
        y: 0,
        floor: 0,
        vy: 0,
        ground: true,
        jump: 0,
        nap: 0,
        speed: (2 * length) / duration,
        swipe: 0,
        speak: 0,
        stumble: 0,
        angle: 0,
        lean: 0,
        land: 0,
        arrival: { z, length, duration },
      });
    });
  }
  inspect(dt, input) {
    this.finishTime += dt;
    this.transition = step(0.036, 0.307, this.finishTime) * (1 - step(0.361, 0.676, this.finishTime));
    if (!this.staged) {
      if (this.finishTime < 0.333) {
        for (const cat of this.cats) if (cat.finish) this.coast(cat, dt);
        return;
      }
      this.gather();
    }
    const t = (this.inspectTime += dt);
    const c = this.player,
      o = this.owner;
    const hiding = this.slept ? this.sleepWin : !!input.nap;
    for (const cat of this.cats) {
      const { z, length, duration } = cat.arrival;
      const f = clamp(t / duration);
      const prev = cat.z;
      cat.z = z + length * (1 - f) ** 2;
      const distance = prev - cat.z;
      cat.speed = distance / dt;
      cat.phase = mod(cat.phase + distance / strideLength(cat.speed), 1);
      cat.angle = dampAngle(cat.angle, -cat.x * 0.186, 4.547, dt);
      const curl = cat.i ? t > duration - 0.072 : hiding;
      cat.nap = damp(cat.nap, curl ? 1 : 0, 6.37, dt);
    }
    const leaving = this.sleepWin && this.verdictTime > 0.843;
    if (leaving) {
      const sign = this.map === 1 ? -1 : 1;
      const away = { x: o.x + 0.948 * sign, z: o.z - 0.271 };
      stepToward(o, away, dt, 1.166 * step(1.128, 1.486, this.verdictTime), null, away);
    } else {
      while (o.route.length > 1 && dist(o, o.route[0]) < 0.078) o.route.shift();
      const next = o.route[0] || this.inspectionSpot;
      stepToward(o, next, dt, dist(o, this.inspectionSpot) < 0.033 ? 0 : 1.581, o.route[1], c);
    }
    o.checking = step(1.34, 2.362, t) * (1 - step(0.328, 0.863, this.verdictTime));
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
      if (t >= 2.653) this.verdictTime += dt;
      if (!this.sleepWin) o.surprise = sin(clamp(this.verdictTime / 1.34) * PI);
      if (!this.sleepWin && this.verdictTime >= 1.288 && this.verdictTime - dt < 1.288)
        this.event('meow', { skin: this.skin });
      if (this.verdictTime > 2.352) {
        this.phase = 'result';
        this.score += [0, 400, 245, 145, 75][this.finalRank];
        this.event('result', { stats: this.summary() });
      }
    }
  }
  summary() {
    return {
      map: this.map,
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
    if (mapId !== this.map) selectMap(this.map);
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
        this.event('go', { skin: this.skin });
      }
      if (this.countdown > 0.15) {
        this.pressed = {};
        this.player.jumpQueue = 0;
      }
      return;
    }
    if (this.phase === 'inspect') {
      this.dynamics.step(dt);
      this.inspect(dt, input);
      this.solvePerson(dt);
      return;
    }
    this.elapsed += dt;
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (!this.comboTime) this.combo = 0;
    this.noise = Math.max(0, this.noise - dt * 1.68);
    moveVacuums(this.robots, this.owner, dt);
    this.frenzy = Math.max(0, this.frenzy - dt);
    this.remoteCD = Math.max(0, this.remoteCD - dt);
    this.dynamics.step(dt);
    if (this.tv) this.addNoise(5.8 * dt);
    const race = this.mode === 'race',
      c = this.player;
    for (let cat of this.cats) {
      cat.beforeX = cat.x;
      cat.beforeZ = cat.z;
      this.advance(dt, cat);
      if (cat.finish > 0) {
        this.coast(cat, dt);
        continue;
      }
      if (!race && cat === c) this.freeMove(dt, cat, input);
      else this.raceMove(dt, cat, input);
      this.physics(dt, cat);
    }
    this.tickOwner(dt);
    this.solvePerson(dt);
    if (!race) {
      this.tryCatch();
      watchNearby(this, dt);
    }
    resolveActors(this, dt);
    this.footfalls();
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
