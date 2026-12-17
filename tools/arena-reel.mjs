// A cut list for two in-engine trailers. Seeks run every simulation tick,
// including voice scheduling, paw contacts and the AI. Only audio output is
// suppressed during seeks. Slow-motion shots use the player's Replay class.
export function createArenaReel(d, drivers) {
  const { fight, play } = drivers();
  const { game, sound } = d;
  const tall = innerHeight > innerWidth;
  const roll = [
    // Map, skin, action, input time in/out, held call.
    [0, 0, 'battle', 0, 3.61, 'meow'],
    [0, 0, 'replay', 2.46, 3.44],
    [1, 2, 'duel', 0, tall ? 2.16 : 3.86, 'chatter'],
    [2, 3, 'battle', tall ? 4.41 : 3.46, 5.96, 'meow'],
    [2, 3, 'replay', 4.32, 5.83],
    [3, 4, 'battle', tall ? 2.84 : 0.94, 5.41, 'chatter'],
    [3, 4, 'replay', tall ? 16.81 : 15.31, 17.91],
    ...(tall
      ? []
      : [
          [1, 5, 'duel', 0.82, 2.45, 'silent'],
          [1, 5, 'replay', 4.67, 5.85],
          [0, 0, 'free', 0.35, 1.62],
          [1, 5, 'free', 0.45, 2.16],
          [2, 3, 'free', 0.71, 2.84],
          [3, 4, 'free', 0.44, 2.54],
        ]),
    [0, 3, 'tour', 0, 1.24],
    [0, 3, 'station', 0, tall ? 1.64 : 4.85, 'meow'],
    [0, 3, 'choices', 0, 2.14],
    [0, 0, 'menu', 0, 1.36],
  ];
  const playing = new WeakMap();
  let current = -1,
    drive,
    clock = 0;
  const events = (d.capturedEvents = []);
  const output = game.onEvent;
  game.onEvent = (e) => {
    if (
      ['arena', 'clash', 'meow', 'knockout', 'playWin', 'flurry', 'damage', 'returnBall', 'whistle'].includes(
        e.type
      )
    )
      events.push([current, e.type, e.line ?? null, game.replay, +game.elapsed.toFixed(3), !!e.power]);
    output(e);
  };
  const tour = () => {
    const next = Math.random;
    Math.random = () => 97.5 / 900000000;
    try {
      d.command('tour');
    } finally {
      Math.random = next;
    }
  };
  async function cue() {
    const [map, skin, mode, start, , chant] = roll[++current];
    const out = sound.event;
    sound.event = () => {};
    try {
      if (mode === 'replay' || mode === 'choices') {
        d.run(77, drive);
        if (game.phase !== 'result') throw Error('Match did not finish');
        if (mode === 'replay') {
          d.command('replay');
          d.command('hide');
          if (!game.replay) throw Error('No replay available');
          drive = undefined;
        } else {
          if (game.rank !== 1) throw Error('Tour route needs another attempt');
          tour();
        }
      } else if (mode === 'station') {
        await d.command('station');
        drive = fight(chant);
      } else {
        d.reset('menu');
        if (game.map !== map) await d.command('map-' + map);
        d.command('skin-' + skin);
        d.reset('menu');
        if (mode === 'menu') drive = undefined;
        else if (mode === 'tour') tour();
        else {
          d.command(mode);
          drive = mode === 'free' ? play() : fight(chant);
        }
      }
      if (game.map !== map || game.skin !== skin) throw Error('Failed to select take ' + current);
      for (let i = 0; i < Math.round(start * 90); i++) {
        d.advance(1 / 90, drive);
        if (i % 6 === 5) d.render(6 / 90);
      }
      d.g.previousTime = -1;
      clock = start;
      sound.update(game);
    } finally {
      sound.event = out;
    }
  }
  return async function capture(fps) {
    if (current < 0 || clock >= roll[current][4] - 1e-6) {
      if (current === roll.length - 1) return 'outro';
      await cue();
    }
    const dt = d.rate() / fps;
    if (game.phase !== 'result') {
      d.advance(dt, drive);
      sound.update(game);
      d.render(dt);
    }
    for (const animation of document.getAnimations()) {
      if (!playing.has(animation)) {
        playing.set(animation, window.recordTime);
        animation.pause();
      }
      animation.currentTime = 1000 * (window.recordTime - playing.get(animation));
    }
    clock += dt;
    return current + ' ' + roll[current][2] + ' ' + game.map + ' ' + clock.toFixed(2) + ' / ' + game.phase;
  };
}
