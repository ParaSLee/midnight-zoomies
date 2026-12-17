// A free-play checklist and score belong to the whole household. A race
// has a separate time, combo chain and sleep verdict for every human seat.
export const scorecard = () => ({
  rank: 1,
  lap: 1,
  combo: 0,
  comboTime: 0,
  comboFlash: 0,
  maxCombo: 0,
  score: 0,
  fishCount: 0,
  broken: 0,
  over: 0,
  jumps: 0,
  clean: 0,
  crashes: 0,
  lapTimes: [],
  lapTime: 0,
  slept: false,
  sleepWin: false,
  finalRank: 0,
  dnf: false,
});

export function setupScores(game, seat) {
  game.runners = game.cats.filter((c) => c.human);
  game.player = game.runners[seat] || game.runners[0];
  game.skin = game.player.id;
  game.multiplayer = game.runners.length > 1;
  game.cards = game.mode === 'free' ? [scorecard()] : game.runners.map(scorecard);
  for (const c of game.runners) {
    c.card = game.cards[c.i] || game.cards[0];
    c.hint = null;
    c.wasBed = c.wasKeys = false;
    c.buttons = {};
  }
  game.restoredLap = 1;
  game.deadline = 0;
}

// Preserve the single-player view API. Simulation writes to the relevant
// runner's card directly, even when the local camera follows a different cat.
export function exposeScore(Game) {
  for (const key of Object.keys(scorecard()))
    Object.defineProperty(Game.prototype, key, {
      get() {
        return this.player.card[key];
      },
      set(v) {
        this.player.card[key] = v;
      },
    });
}

export function rankOf(game, c) {
  let n = 1;
  for (const q of game.cats) {
    if (q === c) continue;
    if (q.finish && !q.card?.dnf) {
      if (!c.finish || c.card?.dnf || q.finish < c.finish || (q.finish === c.finish && q.i < c.i)) n++;
    } else if (
      (!c.finish || c.card?.dnf) &&
      (q.s > c.s + 0.007 || (game.multiplayer && Math.abs(q.s - c.s) <= 0.007 && q.i < c.i))
    )
      n++;
  }
  return n;
}

export function updateOrder(game) {
  for (const c of game.runners) {
    const card = c.card;
    if (card.finalRank) continue;
    const prior = card.rank;
    card.rank = rankOf(game, c);
    if (prior > card.rank && game.elapsed > 1.02) {
      card.over++;
      game.event('pass', { rank: card.rank, to: c.i });
      game.award(32, '超车', c, true, c);
    }
    if (c.finish) {
      card.finalRank = card.rank;
      c.boosting = false;
      c.hint = null;
      if (game.multiplayer && !game.deadline) game.deadline = game.elapsed + 32;
    }
  }
  if (game.deadline && game.elapsed >= game.deadline) {
    for (const c of game.runners)
      if (!c.finish) {
        c.card.dnf = true;
        c.card.finalRank = c.card.rank;
        c.finish = game.elapsed;
      }
  }
  if (game.runners.every((c) => c.finish)) game.finish();
}

export function summary(game, c) {
  const card = c.card;
  return {
    map: game.map,
    score: card.score,
    rank: card.finalRank || card.rank,
    time: c.finish || game.elapsed,
    skin: c.id,
    laps: game.laps,
    level: game.level,
    maxCombo: card.maxCombo,
    broken: card.broken,
    evaded: game.evaded,
    over: card.over,
    fish: card.fishCount,
    clean: card.clean,
    crashes: card.crashes,
    jumps: card.jumps,
    classic: game.classic,
    sleepWin: card.sleepWin,
    dnf: card.dnf,
    stars: card.dnf
      ? 0
      : 1 +
        (card.rank <= 3 ? 1 : 0) +
        (card.rank === 1 ? 1 : 0) +
        ((game.classic ? card.sleepWin : card.crashes < 2 * game.laps) ? 1 : 0) +
        (card.broken >= 3 ? 1 : 0),
  };
}
