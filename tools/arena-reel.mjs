// A cut list for landscape and portrait captures. Every action uses normal
// controls against the live AI. Seek by playing all intervening ticks. Replays
// use the stored input tape, the in-game camera and its actual slow motion.
export function createArenaReel(d, drivers) {
  const { fight } = drivers();
  const { game, sound } = d;
  const tall = innerHeight > innerWidth;
  // Map, coat, bout, start/end simulation time, opponent for solo games.
  const roll = [
    [0, 0, 'box', 0, 3.24, 1],
    [1, 5, 'kick', 0, 2.57, 4],
    [1, 5, 'replay', 0.38, 1.69],
    [2, 2, 'pounce', 0, 2.85, 3],
    [2, 2, 'replay', 0.14, 1.026],
    [3, 4, 'battle', 0, 4.34],
    ...(tall
      ? []
      : [
          [3, 4, 'replay', 6.99, 7.982],
          [0, 3, 'battle', 1.14, 4.895],
          [0, 3, 'replay', 4.12, 5.101],
          [1, 1, 'roam', 0, 1.82],
        ]),
    [0, 4, 'menu', 0, 1.72],
  ];
  const playing = new WeakMap();
  let shot = -1,
    drive,
    until;
  const events = (d.capturedEvents = []);
  const forward = game.onEvent;
  game.onEvent = (e) => {
    if (['arena', 'clash', 'meow', 'knockout', 'flurry', 'damage', 'technique'].includes(e.type)) {
      events.push([shot, e.type, e.line ?? null, game.replay, +game.elapsed.toFixed(3), !!e.power, e.kind]);
    }
    forward(e);
  };
  const strategy = (action) => {
    const base = fight(action === 'battle');
    let first = true;
    return (g) => {
      if (action === 'roam') {
        if (first) g.tap('meow');
        first = false;
        return { z: g.time < 1.29 ? 0.76 : 0 };
      }
      if (action === 'kick' && g.time < 1.5) return { pawHeld: true, meowHeld: true, x: 1, z: 0.35 };
      if (action === 'box' && g.time < 1.37) return { pawHeld: true, meowHeld: true };
      if (action === 'pounce' && g.time < 1.32) {
        if (first) g.tap('dodge');
        first = false;
        return { pawHeld: g.time > 0.244, meowHeld: true };
      }
      return base(g);
    };
  };
  async function cue() {
    const [map, skin, action, start, end, rival] = roll[++shot];
    const out = sound.event;
    sound.event = () => {};
    try {
      if (action === 'replay') {
        d.run(77, drive);
        if (game.phase !== 'result') throw Error('Match did not finish');
        d.command('replay');
        d.command('hide');
        if (!game.replay) throw Error('No replay available');
        drive = undefined;
      } else {
        d.reset('menu');
        if (game.map !== map) await d.command('map-' + map);
        d.command('skin-' + skin);
        const mode =
          action === 'menu' ? 'menu' : action === 'roam' ? 'free' : action === 'battle' ? 'battle' : 'duel';
        d.reset(mode, false, null, rival);
        drive = mode === 'menu' ? undefined : strategy(action);
      }
      if (game.map !== map || game.skin !== skin) throw Error('Failed to select take ' + shot);
      for (let i = 0; i < Math.round(start * 90); i++) {
        d.advance(1 / 90, drive);
        if (i % 6 === 5) d.render(6 / 90);
      }
      d.g.previousTime = -1;
      until = end;
      sound.update(game);
    } finally {
      sound.event = out;
    }
  }
  let time = Infinity;
  return async function capture(fps) {
    if (shot < 0 || time >= until - 1e-6) {
      if (shot === roll.length - 1) return 'outro';
      await cue();
      time = roll[shot][3];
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
    time += dt;
    return shot + ' ' + roll[shot][2] + ' ' + game.map + ' ' + time.toFixed(2) + ' / ' + game.phase;
  };
}
