import { damp, clamp, dist, sin, cos, angleDiff, mix } from './math.js';
import { course, desk, floorAt, track, solids, touches } from './level.js';
import { stepToward } from './human.js';
import { pathfind, visible } from './navigation.js';
import { openPath } from './impact.js';
import { speak } from './voices.js';
import { tense } from './battle.js';

const job = (key, title, total, tip) => ({ key, title, total, tip });
export const outingList = [
  [
    job('laser', '扑住红点', 4, '追到光点上，或在旁边挥爪'),
    job('gather', '吸引同伴', 3, '在同伴附近猫叫，让它们转头'),
    job('tv', '打开电视', 1, '跳上客厅茶几，拍遥控器'),
    job('smash', '打翻物品', 4, '冲过去或挥爪扫落杯子'),
  ],
  [
    job('snack', '抢到投喂', 3, '找地上的光圈接零食，别让同伴先叼走'),
    job('cup', '碰翻茶具', 1, '掀翻茶壶或茶杯'),
    job('clap', '和猫击掌', 1, '靠近同伴猫叫，等它举爪时挥爪'),
    job('keys', '乱敲键盘', 1, '跳上电脑桌，踩过键盘'),
  ],
  [
    job('return', '把球拍回去', 3, '面对来球，球到脚边时挥爪'),
    job('ride', '搭乘扫地机', 1, '对准扫地机，跳上去站稳'),
    job('swat', '拍中同伴', 3, '靠近同伴，挥爪命中'),
    job('fish', '找到小鱼干', 4, '收集地图上的金色小鱼'),
  ],
  [
    job('coach', '完成体育口令', 4, '在老师附近，听哨后按提示做动作'),
    job('tv', '打开投影', 1, '找到遥控器，跳上讲台挥爪'),
    job('smash', '打翻文具杂物', 4, '冲过笔筒、纸巾盒或杯子'),
    job('gather', '操场集合', 3, '靠近同伴猫叫，吸引它们的注意'),
  ],
];

function closest(list, c, take = () => true) {
  let dist2 = Infinity,
    best;
  for (const item of list) {
    if (!take(item)) continue;
    const d = dist(c, item);
    if (d < dist2) {
      best = item;
      dist2 = d;
    }
  }
  return best;
}

export function findTask(game, key) {
  const p = game.player;
  switch (key) {
    case 'cup':
    case 'smash': {
      // Already bumped by a bot? A surviving prop can still score, but
      // prefer one in its original location to chasing a rolling ball.
      const available = (b) =>
        !b.scored && !b.shattered && (key === 'smash' || b.kind === 'cup' || b.kind === 'teapot');
      return closest(game.props, p, (b) => !b.broken && available(b)) || closest(game.props, p, available);
    }
    case 'ride':
      return closest(game.robots, p);
    case 'fish':
      return closest(game.fish, p, (q) => !q.taken);
    case 'keys':
      return desk;
    case 'tv':
      return course.remote;
    case 'clap':
    case 'gather':
    case 'swat':
      return closest(game.cats, p, (c) => c !== p && !c.out);
    default:
      return game.owner;
  }
}

export const activityNames = ['镭射捕手', '茶点争夺', '接球高手', '体育课'];
export const cues = ['跳起来', '挥爪', '猫叫', '冲刺'];
export const activityFields = 'px py pz tx tz active age cooldown success cue round rival flight lift'.split(
  ' '
);

export function beginOuting(g) {
  const o = g.owner;
  const path = pathfind(g.player, track(2.76, 1.16));
  const start = path[path.length - 1] || { x: 1, z: 2.5 };
  Object.assign(o, start, {
    mode: 'play',
    stand: 1,
    sit: 1,
    yaw: Math.atan2(g.player.x - start.x, g.player.z - start.z),
  });
  return {
    px: o.x,
    py: 0,
    pz: o.z,
    tx: o.x,
    tz: o.z,
    active: 0,
    age: 0,
    cooldown: 0.51,
    success: 0,
    cue: 0,
    round: 0,
    rival: -1,
    flight: 0,
    lift: 0,
    waypoint: 0,
    call: 0,
    rest: 0,
    think: 0,
  };
}

export function requestPlay(g, c) {
  const o = g.owner,
    a = g.outing;
  if (!a || dist(o, c) > 7.51 || !visible(c, o, 0.03, g.partitions)) return;
  a.call = 4.53;
  if (o.target !== c.i) {
    o.route = [];
    o.repath = 0;
    o.target = c.i;
  }
  if (!a.active) a.cooldown = Math.min(a.cooldown, 0.47);
}

function nearest(g) {
  const o = g.owner;
  let nearest = g.runners[o.target] || g.player;
  let d = dist(o, nearest);
  for (const c of g.runners) {
    if (c.out) continue;
    const score = dist(o, c);
    if (score + 0.431 < d) {
      d = score;
      nearest = c;
    }
  }
  return nearest;
}

function winner(g, c, what, score = 96) {
  const a = g.outing;
  a.success = 0.89;
  a.cooldown = 1.19;
  a.active = 0;
  a.rival = -1;
  const job = g.jobs[0];
  g.objective(job.key);
  g.award(score, what, c, true, c);
  c.stamina = Math.min(100, c.stamina + 19);
  if (g.map === 1) c.hp = Math.min(100, c.hp + 21);
  tense(c, 13, 24);
  g.event('playWin', { p: c });
}

function launch(g, c) {
  const a = g.outing,
    o = g.owner;
  const range = dist(c, o);
  const sx = (c.x - o.x) / Math.max(0.05, range),
    sz = (c.z - o.z) / Math.max(0.05, range);
  const side = (a.round % 2 ? 1 : -1) * g.random(0.55, 0.98);
  // An easy straight serve teaches the first return. The next two
  // aim left and right so that the receiver has to move to intercept.
  const aim = g.map === 2 ? [0, 0.66, 0.91][a.round % 3] : 1;
  let landing;
  for (const scale of [1, -1, 0.46, -0.46, 0]) {
    const d = g.map === 2 ? range : clamp(range + 0.27 * sin(4 * a.round), 1.09, 3.421);
    const target = { x: o.x + sx * d + sz * side * scale * aim, z: o.z + sz * d - sx * side * scale * aim };
    if (solids.some((b) => b.h > 0.069 && touches(target, b, 0.184)) || !visible(o, target, 0.126)) continue;
    landing = target;
    break;
  }
  if (!landing && g.map !== 3) {
    a.cooldown = 0.63;
    return;
  }
  a.round++;
  a.age = 0;
  a.active = 1;
  a.rival = -1;
  a.sx = o.x;
  a.sz = o.z;
  a.tx = landing?.x ?? o.x;
  a.tz = landing?.z ?? o.z;
  a.px = a.tx;
  a.pz = a.tz;
  a.py = 0.039;
  a.flight = g.map === 2 ? clamp(range * 0.376, 0.72, 1.39) : 0.677;
  o.arm = side > 0 ? 1 : -1;
  o.lastSeen = { x: a.tx, z: a.tz, y: g.map === 3 ? 0.37 : 0 };
  if (g.map === 3) {
    // Each set of four uses all commands, without echoing the last whistle.
    if (!a.order?.length) {
      a.order = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) {
        const j = Math.floor(g.random(0, k + 1));
        [a.order[k], a.order[j]] = [a.order[j], a.order[k]];
      }
      if (a.order[3] === a.cue && a.round > 1) [a.order[0], a.order[3]] = [a.order[3], a.order[0]];
    }
    a.cue = a.order.pop();
    a.whistle = g.time;
    g.event('whistle', { p: { x: o.x, y: 1.52, z: o.z } });
  }
  if (g.map < 2 && a.round % 3 === 2) {
    const q = g.cats.find(
      (cat) => !cat.human && !cat.out && dist(cat, landing) < 3.1 && visible(cat, landing, 0.133)
    );
    if (q) a.rival = q.i;
  }
}
function nearToken(c, a, radius) {
  const dx = a.px - c.x,
    dz = a.pz - c.z;
  if (Math.hypot(dx, dz) < radius) return true;
  if (!c.swipe || c.swipe > 0.338 || c.swipe < 0.122) return false;
  const ahead = -sin(c.angle) * dx - cos(c.angle) * dz;
  return ahead > 0 && ahead < 0.63 && Math.abs(dx * cos(c.angle) - dz * sin(c.angle)) < 0.301;
}

function play(g, c, dt) {
  const a = g.outing,
    o = g.owner;
  const t = (a.age += dt);
  if (g.map === 3) {
    for (const r of g.runners) {
      if (r.out || dist(r, o) > 5.7 || !visible(o, r, 0.017, g.partitions)) continue;
      const action = [r.lastJump, r.lastSwipe, r.lastCall, r.lastBoost][a.cue];
      if (t > 0.136 && action > a.whistle && (a.cue !== 3 || (r.boosting && r.speed > 1.32))) {
        winner(g, r, '口令正确', 117);
        return;
      }
    }
  } else if (g.map === 0) {
    const target = { x: a.tx + 0.457 * sin(t * 2.74), z: a.tz + 0.293 * sin(t * 4.07) };
    if (solids.some((b) => b.h > 0.045 && touches(target, b, 0.063))) {
      target.x = a.tx;
      target.z = a.tz;
    }
    a.px = damp(a.px, target.x, 9.2, dt);
    a.pz = damp(a.pz, target.z, 9.2, dt);
    a.py = floorAt({ x: a.px, z: a.pz }, 0.118) + 0.032;
    o.lastSeen.x = a.px;
    o.lastSeen.z = a.pz;
  } else {
    const hand = g.person.joints[o.arm === 1 ? 25 : 26];
    const start = 0.563;
    if (t <= start) {
      a.px = a.ox = hand.x;
      a.pz = a.oz = hand.z;
      a.py = a.oy = hand.y;
    } else if (a.active === 2) {
      // Return the toy to the same hand. The catcher bends to meet it.
      const u = clamp((t - start) / a.flight);
      a.px = mix(a.ox, hand.x, u);
      a.pz = mix(a.oz, hand.z, u);
      a.py = mix(a.oy, hand.y, u) + 1.496 * u * (1 - u);
      if (u === 1) winner(g, g.cats[a.sender], '漂亮回球', 128);
      return;
    } else {
      const ball = g.map === 2;
      const u = clamp((t - start) / a.flight);
      const top = ball ? 0.159 : 0.146;
      if (ball) {
        a.px = mix(a.ox, a.tx, u);
        a.pz = mix(a.oz, a.tz, u);
        a.py = mix(a.oy, top, u) + 0.661 * u * (1 - u);
      } else {
        a.px = mix(a.ox, a.tx, u);
        a.pz = mix(a.oz, a.tz, u);
        a.py = mix(a.oy, top, u) + 2.06 * u * (1 - u);
      }
      if (u === 1)
        a.py +=
          Math.abs(sin((t - start - a.flight) * 9.44)) * 0.139 * Math.exp(-3.2 * (t - start - a.flight));
      if (ball && u > 0.15) {
        for (const r of g.runners) {
          if (r.out || r.swipe > 0.339 || r.swipe < 0.119 || Math.abs(r.y + 0.21 - a.py) > 0.277) continue;
          if (
            !nearToken(r, a, 0.355) ||
            !openPath({ x: r.x, y: r.y + 0.213, z: r.z }, { x: a.px, y: a.py, z: a.pz }, 0.061)
          )
            continue;
          a.ox = a.px;
          a.oz = a.pz;
          a.oy = a.py;
          a.sender = r.i;
          a.active = 2;
          a.age = start;
          a.flight = clamp(dist(o, r) * 0.296, 0.51, 1.33);
          g.event('returnBall', { p: r });
          return;
        }
      }
    }
  }
  if (g.map === 0 || (g.map === 1 && t > 0.583)) {
    for (const q of g.cats) {
      if (q.out || (!q.human && (q.i !== a.rival || t < 1.49))) continue;
      if (q.human && !q.swipe && q.speed < 0.31 && q.y < 0.057) continue;
      if (!nearToken(q, a, 0.326) || Math.abs(q.y + 0.172 - a.py) > 0.306) continue;
      if (q.human)
        winner(
          g,
          q,
          g.map === 0 ? '抓到红点' : q.y > 0.112 ? '空中叼住' : '抢到零食',
          q.y > 0.112 ? 165 : 94
        );
      else {
        a.active = 0;
        a.cooldown = 1.04;
        g.event('stolen', { p: q });
        speak(g, q, 'trill');
      }
      return;
    }
  }
  if (t > [2.91, 4.06, 3.32, 2.91][g.map] || dist(c, o) > 7.93) {
    a.active = 0;
    a.cooldown = 0.795;
  }
}

export function interact(g, dt) {
  const a = g.outing,
    o = g.owner;
  o.time += dt;
  for (const name of ['success', 'cooldown', 'call', 'rest']) a[name] = Math.max(0, a[name] - dt);
  o.surprise = Math.max(0, o.surprise - dt * 1.53);
  o.caughtCD = Math.max(0, o.caughtCD - dt);
  if (!a.call && !a.active) o.target = nearest(g).i;
  const c = g.cats[o.target];
  const d = dist(c, o);
  if ((a.think -= dt) <= 0) {
    a.think = 0.146;
    a.sees = d < 4.83 && visible(o, c, 0.071, g.opaque);
  }
  const near = a.sees && d < 4.21;
  const walking = !near && !a.active && !a.success;
  if (walking) {
    o.repath -= dt;
    if (o.repath <= 0) {
      const waypoint = track([2.8, 6.6, 11.7, 7.1, 3.8][a.waypoint], 0.91);
      const goal = a.call ? c : waypoint;
      o.route = pathfind(o, goal);
      o.repath = 0.89;
      if (!a.call && (!o.route.length || dist(o, o.route[o.route.length - 1]) < 0.28)) {
        a.waypoint = (a.waypoint + 1) % 5;
        a.rest = 1.34;
      }
    }
    while (o.route.length > 1 && dist(o, o.route[0]) < 0.135) o.route.shift();
  }
  const next = o.route[0] || o;
  stepToward(o, next, dt, walking && !a.rest ? 1.21 : 0, walking ? o.route[1] : null, c);
  if (
    !a.active &&
    near &&
    !a.cooldown &&
    o.speed < 0.28 &&
    d > 0.492 &&
    Math.abs(angleDiff(o.yaw, Math.atan2(c.x - o.x, c.z - o.z))) < 0.686
  )
    launch(g, c);
  if (a.active) play(g, c, dt);
  const show = a.active ? (g.map === 0 ? 0.84 : g.map === 3 ? 0.31 : 1) : 0;
  o.checking = damp(o.checking, near ? (a.active ? 0.86 : 0.32) : 0, 5.87, dt);
  o.gesture = damp(o.gesture, show, 5.22, dt);
  o.reach = o.gesture;
  if (g.runners.some((q) => q.ride !== -1 && q.ground)) g.objective('ride');
}
