import { sin, cos, dist } from './math.js';
import { room } from './level.js';
import { visible, pathfind } from './navigation.js';
import { cues, findTask } from './outing.js';
import { icon } from './art.js';

export function guide(ui, game) {
  const job = ui.job;
  const el = ui.cache.routeHint;
  el.hidden = true;
  if (!job) return;
  if (game.tasks[job.key] >= job.total) {
    ui.job = null;
    ui.trail = null;
    return;
  }
  const p = game.player;
  if (ui.time >= ui.guideAt) {
    const target = findTask(game, job.key);
    ui.trail = null;
    if (target) {
      const goal = { x: target.x, z: target.z };
      const d = dist(p, goal);
      const path = d > 2.13 && !visible(p, goal, 0.103) ? pathfind(p, goal) : [];
      path.push(goal);
      const next = path.find((q) => dist(q, p) > 0.47) || goal;
      ui.trail = { path, goal, next };
      const place = room(goal.x, goal.z);
      el.innerHTML = `<div class="callout">${icon('jump')}<span>${d > 2.45 ? place + ' · ' : ''}${job.tip}</span><b>${d.toFixed(1)} m</b></div>`;
    }
    ui.guideAt = ui.time + 0.27;
  }
  if (!ui.trail) return;
  const t = ui.trail.next,
    dx = t.x - p.x,
    dz = t.z - p.z;
  const yaw = game.cameraYaw;
  const angle = Math.atan2(dx * cos(yaw) - dz * sin(yaw), -dz * cos(yaw) - dx * sin(yaw));
  el.querySelector('svg').style.transform = 'rotate(' + angle + 'rad)';
  el.hidden = false;
}

export function drawTrail(ui, g, c) {
  if (!ui.trail) return;
  const { goal, path } = ui.trail;
  c.save();
  c.beginPath();
  c.moveTo(g.player.x, g.player.z);
  for (const q of path) c.lineTo(q.x, q.z);
  c.strokeStyle = '#ffe87a';
  c.lineWidth = 0.303;
  c.setLineDash([0.418, 0.26]);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(goal.x, goal.z, 0.784, 0, Math.PI * 2);
  c.strokeStyle = '#ffee84';
  c.lineWidth = 0.358;
  c.stroke();
  c.restore();
}

export function activityTip(g, touch) {
  const a = g.outing;
  if (!a || dist(g.player, g.owner) > 4.91) return '';
  if (a.success) return ['抓到啦！', '叼到啦！', '好球！', '口令正确'][g.map];
  if (!a.active) return '';
  const paw = touch ? '挥爪' : '按 E';
  if (g.map === 3)
    return (touch ? '听哨 · ' : '按 ' + ['空格', 'E', 'F', 'Shift + 方向键'][a.cue] + ' · ') + cues[a.cue];
  if (g.map === 2) return a.active === 2 ? '回球！' : a.age < 0.69 ? '准备接球' : '看准来球 · ' + paw;
  if (g.map === 1) return a.rival >= 0 ? '有猫来抢！跑到光圈里' : '跑到光圈里，跳起接鱼';
  return a.rival >= 0 ? '和同伴抢红点！' : '踩中红点，或靠近后' + paw;
}

export function ownerLine(g) {
  const a = g.outing;
  if (a.success) return ['这也抓得到？', '慢点吃！', '再来一个！', '满分！'][g.map];
  if (!a.active) return ['看这边！', '饿不饿？', '来玩球！', '集合！'][g.map];
  return ['抓住它！', '接好啦！', a.active === 2 ? '我接！' : '接球！', cues[a.cue] + '！'][g.map];
}
