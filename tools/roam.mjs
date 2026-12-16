// A second demonstration using the normal free movement and orbit controls.
export function createRoam() {
  const points = [
    [0.25, 1.42, 0.1, 'dash'],
    [1.51, -0.5, 0.17],
    [1.75, -3.4, 0.22, 'dash'],
    [1.77, -5.75, 0.16],
    [2.35, -7.63, 0.21, 'leap'],
    [4.87, -7.12, 0.13],
    [7.21, -7.47, 0.17],
    [9.02, -7.78, 0.18],
    [11.09, -7.44, 0.17, 'leap'],
    [12.97, -6.39, 0.18],
    [13.18, -3.71, 0.14],
    [13.87, -1.72, 0.113],
    [13.87, -1.72, 0, 'meow', 1.53],
    [11.18, -1.27, 0.19, 'watch'],
    [11.26, 1.37, 0.13, 'watch'],
    [11.26, 1.37, 0, 'nap', 3.34],
    [13.38, 2.87, 0.16],
    [13.43, 4.62, 0.142, 'leap'],
    [13.43, 4.62, 0, 'rest', 5.3],
  ];
  let section = 0,
    start = 0,
    once = false;
  return function roam(game) {
    const { player: p, owner: o, elapsed: t } = game;
    const [tx, tz, stop, mode, wait] = points[section];
    const dx = tx - p.x,
      dz = tz - p.z,
      d = Math.hypot(dx, dz);
    const walking = !wait;
    const theta = Math.atan2(-dx, -dz);
    const observing = ['meow', 'nap', 'watch'].includes(mode);
    const yaw = observing
      ? Math.atan2(p.x - o.x, p.z - o.z)
      : mode === 'rest'
        ? -Math.PI + (t - start) * 0.88
        : theta;
    const diff = Math.atan2(Math.sin(yaw - game.cameraYaw), Math.cos(yaw - game.cameraYaw));
    const pitch = observing ? 0.165 : mode === 'rest' ? -0.103 : 0.036;
    game.orbit(-Math.max(-0.029, Math.min(0.029, diff * 0.038)), (pitch - game.pitch) * 0.03);
    if (!once && (mode !== 'rest' || t - start > 3.65)) {
      if (mode === 'meow' || mode === 'rest') game.tap('meow');
      if (mode === 'leap') game.tap('jump');
      once = true;
    }
    const input = {
      x: walking ? Math.sin(game.cameraYaw - theta) : 0,
      z: walking ? Math.cos(game.cameraYaw - theta) : 0,
      boost: mode === 'dash' && d > 0.57,
      nap: mode === 'nap',
    };
    if (walking ? d < stop : t - start > wait) {
      section = Math.min(points.length - 1, section + 1);
      once = false;
      start = t;
    }
    return input;
  };
}
