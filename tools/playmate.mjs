// One controller for all four activities. No game state is written directly.
export function createPlaymate() {
  return (g) => {
    const a = g.outing,
      c = g.player;
    if (!a?.active) return {};
    const reach = (x, z, max) => {
      const dx = x - c.x,
        dz = c.z - z,
        d = Math.hypot(dx, dz);
      if (d < 0.081 && max === 1) return {};
      const r = Math.min(max, 5 * d) / Math.max(0.001, d);
      return { x: dx * r, z: dz * r };
    };
    if (g.map < 2) {
      if (g.map === 1 && Math.abs(a.age - 0.69) < 0.006) g.tap('jump');
      const dx = (g.map ? a.tx : a.px) - c.x,
        dz = c.z - (g.map ? a.tz : a.pz),
        d = Math.hypot(dx, dz);
      return d > 0.081 ? { x: dx / d, z: dz / d } : {};
    }
    if (g.map === 2 && a.age > 0.86)
      return { pawHeld: true, ...(a.active === 1 ? reach(a.tx, a.tz, 0.5) : {}) };
    if (g.map === 3 && a.age > 0.3) {
      if (a.cue === 3) return { x: -0.9, boost: true };
      g.tap(['jump', 'paw', 'meow'][a.cue]);
    }
    return {};
  };
}
