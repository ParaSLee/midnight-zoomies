// Play a full arena match entirely through the same buttons and stick as the
// keyboard/touch controller. This also runs inside the recording browser.
export function createBrawler(chant = 'meow', precision = 0.133) {
  let nextChallenge = 7.45;
  return (game) => {
    const c = game.player,
      t = game.elapsed;
    const range = (q) => Math.hypot(q.x - c.x, q.z - c.z);
    const opponents = game.cats.filter((q) => c !== q && !q.out).sort((a, b) => range(a) - range(b));
    const nearest = opponents[0];
    const input = { pawHeld: true, [chant + 'Held']: t < 5.18 };
    if (c.out || !nearest) return input;
    const threat = opponents.find((q) => range(q) < 0.94 && q.windup && q.windup < precision);
    if (threat && !c.evadeCD) game.tap('dodge');
    const d = range(nearest);
    if (d > 0.79 && !c.swipe && !c.riposte && !c.dodging && !c.flurry) {
      const r = Math.min(d, 1) / d;
      input.x = (nearest.x - c.x) * r;
      input.z = (c.z - nearest.z) * r;
      input.boost = d > 1.4;
      input.pawHeld = false;
    }
    if (t > nextChallenge && d < 1.67) {
      game.tap(chant === 'chatter' ? 'meow' : 'chatter');
      nextChallenge = t + 4.6;
    }
    if (!c.riposte && nearest.guard > 0.162) input.pawHeld = false;
    return input;
  };
}
