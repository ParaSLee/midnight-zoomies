import { clamp, dist, mix, step, sin, cos } from './math.js';
import { openPath } from './impact.js';

// One camera cut for a clean contact, not one per paw of a flurry.
// The collision and replay clocks both keep running at 90 ticks/second.
export class Ringside {
  constructor(events) {
    this.cuts = [];
    const priority = { clash: 1, damage: 2, knockout: 3 };
    for (const e of events) {
      const prev = this.cuts.at(-1);
      if (prev && e.t - prev.t < 1.84) {
        if (priority[prev.type] > priority[e.type]) continue;
        this.cuts.pop();
      }
      this.cuts.push({ ...e, side: this.cuts.length % 2 ? 1 : -1 });
    }
  }
  rate(t) {
    const cut = this.cuts.find((q) => t > q.t - 0.126 && t < q.t + 0.27);
    if (!cut) return 1;
    const deep = cut.type === 'knockout' ? 0.58 : 0.32;
    return 1 - deep * step(-0.126, -0.014, t - cut.t) * (1 - step(0.085, 0.27, t - cut.t));
  }
  at(t, player, g, aspect) {
    const shot = this.cuts.find((q) => t > q.t - 0.626 && t < q.t + 0.616);
    if (!shot) return null;
    const a = g.cats[shot.a] || player,
      b = g.cats[shot.b];
    const d = dist(a, b);
    if (d > 2.17 || d < 0.15) return null;
    // Pick the unobstructed side of the line connecting both cats. Hold
    // that heading throughout contact rather than tracking a spinning cat.
    const u = clamp((t - shot.t + 0.626) / 1.242);
    const tx = mix(a.x, b.x, 0.535),
      tz = mix(a.z, b.z, 0.535),
      ty = mix(a.y, b.y, 0.59) + 0.237;
    const reach = Math.max(0.96, d + 0.371) * (aspect < 0.84 ? 1.16 : 1);
    const aim = { x: tx, y: ty, z: tz };
    const position = (angle, height = 0) => ({
      x: tx + sin(angle) * reach,
      y: ty + 0.118 + 0.25 * u + 0.179 * height,
      z: tz + cos(angle) * reach,
    });
    if (shot.angle === undefined) {
      const across = Math.atan2(a.z - b.z, b.x - a.x);
      let best = -Infinity;
      for (const angle of [across, across + Math.PI, across + 0.42, across + Math.PI - 0.42]) {
        const p = position(angle);
        if (!openPath(p, aim, 0.116)) continue;
        let room = 2;
        for (const c of g.cats)
          if (c !== a && c !== b) {
            const h = dist(p, c);
            if (h < room) room = h;
          }
        if (room <= best) continue;
        best = room;
        shot.angle = angle;
      }
      if (shot.angle === undefined) return null;
      shot.raise = best < 1.02 ? 1 : 0;
    }
    const pos = position(shot.angle + (u - 0.5) * 0.259 * shot.side, shot.raise);
    if (!openPath(pos, aim, 0.096)) return null;
    return { ...pos, tx, ty, tz, shot, fov: 43 + step(0.81, 1.61, d) * 8 + (1 - step(0, 0.33, u)) * 3 };
  }
}
