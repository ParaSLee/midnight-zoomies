// A short edit of four in-engine race replays. Keep this function
// self-contained so it can run inside the browser's recording context.
export function createReel(dev, createDriver) {
  // [map and coat, in, out] in race-clock seconds, including the countdown.
  const edits = [
    [0, -3, 3.21],
    [1, 0.321, 1.95],
    [1, 3.81, 5.31],
    [1, 16.52, 18.31],
    [2, 4.91, 5.644],
    [2, 9.976, 11.674],
    [2, 12.092, 13.428],
    [3, 0.112, 1.418],
    [3, 4.12, 5.565],
    [3, 10.26, 12.14],
    [3, 24.45, 26.44],
    [3, 26.53, 27.852],
    [0, 9.969, 12.95],
    [0, 13.22, 13.96],
    [0, 17.64, Infinity],
  ];
  const { game, sound } = dev;
  const clock = () => game.time - 244 / 90;
  let current = -1;
  const overlay = document.querySelector('#overlay');
  overlay.style.visibility = 'hidden';
  async function cue(index) {
    const [id, start] = edits[index];
    const emit = sound.event;
    sound.event = () => {};
    try {
      if (game.map !== id || !game.replay || clock() > start) {
        dev.reset();
        await dev.command('map-' + id);
        dev.command('skin-' + id);
        dev.reset('race');
        dev.run(80, createDriver());
        if (game.phase !== 'result' || game.map !== id) throw Error('Missing race on map ' + id);
        dev.command('replay');
        if (!game.replay || !dev.view.cinema) throw Error('Unable to start the film replay');
      }
      // Advance every input tick, refreshing transient visuals during seeks.
      for (let step = 0; clock() < start; step++) {
        if (!game.replay || step > 90 * 70) throw Error('Requested shot outside the recording');
        dev.advance(1 / 90);
        if (step % 6 === 5) dev.render(6 / 90);
      }
      dev.g.previousTime = -1;
      current = index;
    } finally {
      sound.event = emit;
    }
  }
  return async function capture(fps) {
    if (current < 0 || clock() >= edits[current][2]) await cue(current + 1);
    const dt = dev.rate() / fps;
    dev.advance(dt);
    sound.update(game);
    dev.render(dt);
    if (game.phase === 'result' && current !== edits.length - 1)
      throw Error('Replay ended before the last cut');
    return game.phase === 'result' ? 'result' : game.phase + ' / ' + game.map + ' / ' + current;
  };
}
