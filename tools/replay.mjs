// A recorded route expressed as stick targets, button presses and held buttons.
// Only normal input methods are used. Both the gameplay test and the demo use it.
export function createReplay() {
  const used = new Set();
  function once(name) {
    if (used.has(name)) return false;
    used.add(name);
    return true;
  }
  const route = [
    [0, 0.465],
    [5.58, -0.737],
    [10.5, 0.011],
    [13.1, 0.399],
    [16.51, -0.403],
    [19.81, 0.04],
    [24.47, -0.52],
    [29.26, -0.09],
    [36.82, 0.15],
    [38.61, -0.079],
    [44.09, 0.312],
    [48.56, -0.82],
    [51.1, -0.28],
  ];
  return function drive(game) {
    const { player } = game;
    const s = player.s;
    const boost = (s > 15 && s < 17) || (s > 30.3 && s < 31.62) || s >= 43.5;
    let lane = 0;
    for (const [from, to] of route) if (s > from) lane = to;
    const x = Math.max(-1, Math.min(1, (lane - player.lane - 0.065 * player.side) * 6));
    if (game.phase === 'playing') {
      if (game.hint && game.hint.near < 0.399 && !game.hint.ob.robot) game.tap('jump');
      if (((s > 20.82 && s < 22.49) || (s > 47.55 && s < 49.27)) && once(s > 40 ? 'robot2' : 'robot1'))
        game.tap('jump');
      for (const k of [3.15, 7.03, 11.51, 36.735, 43.78, 50.85])
        if (s >= k && once('paw' + k)) game.tap('paw');
      if (s >= 33.31 && once('meow')) game.tap('meow');
    }
    return { x: s < 0.13 ? 0 : x, boost, nap: game.inspectTime >= 0.93 };
  };
}
