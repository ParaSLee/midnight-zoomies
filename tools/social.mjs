// Film real free-roam inputs. The same driver works at any recording frame
// rate: simulation time determines the paw and meow edges. No teleports or
// pose overrides are used. Seek by playing through the parts between shots.
export function createSocial(dev, createRoam) {
  const { game, sound } = dev;
  const edits = [
    // Map, coat, action, in and out (simulation seconds).
    [1, 4, 'menu', 0.26, 1.81],
    [1, 5, 'call', 0.07, 3.46],
    [2, 4, 'slap', 0.12, 2.25],
    [0, 5, 'run', 0.41, 2.46],
    [0, 5, 'run', 3.49, 5.63],
    [0, 5, 'run', 10.67, 12.79],
    [0, 5, 'run', 14.87, 18.14],
    [3, 4, 'clap', 0.08, 2.61],
  ];
  let shot = -1,
    clock = 0,
    drive;
  const animationStarts = new WeakMap();
  const events = (dev.capturedEvents = []);
  const forward = game.onEvent;
  game.onEvent = (e) => {
    if (['answer', 'stamp', 'groom', 'slap', 'clap', 'caught', 'touch', 'wake', 'break'].includes(e.type))
      events.push([e.type, e.kind, shot, +game.time.toFixed(3)]);
    forward(e);
  };
  async function cut() {
    const [map, skin, action, start] = edits[++shot];
    const emit = sound.event;
    sound.event = () => {};
    try {
      if (!shot || map !== game.map || skin !== game.skin || edits[shot - 1][2] !== action) {
        dev.reset('menu');
        if (game.map !== map) await dev.command('map-' + map);
        dev.command('skin-' + skin);
        dev.reset(action === 'menu' ? 'menu' : 'free');
        clock = 0;
        const walk = createRoam();
        let called = false,
          raised = false;
        drive = (g) => {
          if (action === 'run') return { ...walk(g), nap: false };
          if (!called && g.time > 0.366 && (action === 'call' || action === 'clap')) {
            called = true;
            g.tap('meow');
          }
          if (!raised && ((action === 'slap' && g.time > 0.569) || (action === 'clap' && g.time > 1.337))) {
            raised = true;
            g.tap('paw');
          }
          return {};
        };
      }
      if (game.map !== map || game.skin !== skin) throw Error('Lost the selected map or cat');
      while (clock < start) {
        const dt = Math.min(0.05, start - clock);
        dev.advance(dt, drive);
        dev.render(dt);
        clock += dt;
      }
      dev.g.previousTime = -1;
    } finally {
      sound.event = emit;
    }
  }
  return async function capture(fps) {
    if (shot < 0 || clock >= edits[shot][4]) await cut();
    const action = edits[shot][2];
    // Leave a little extra time to see the moment the two pads touch.
    const slow =
      (action === 'slap' && clock > 0.603 && clock < 1.501) ||
      (action === 'clap' && clock > 1.31 && clock < 1.711) ||
      (action === 'run' && clock > 16.87 && clock < 17.398);
    const dt = (slow ? 0.58 : 1) / fps;
    dev.advance(dt, drive);
    sound.update(game);
    dev.render(dt);
    for (const a of document.getAnimations()) {
      if (!animationStarts.has(a)) {
        animationStarts.set(a, window.recordTime);
        a.pause();
      }
      a.currentTime = (window.recordTime - animationStarts.get(a)) * 1000;
    }
    clock += dt;
    return shot === edits.length - 1 && clock >= edits[shot][4] ? 'outro' : action + ' / ' + shot;
  };
}
