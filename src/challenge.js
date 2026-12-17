import { validSkin, lineup } from './coats.js';
import { timeText } from './math.js';

// A scorecard never contains a network address, invitation, account or save.
// These challenges are friendly targets. They confer no rank or online prize.
export const publicHome = 'https://paraslee.github.io/midnight-zoomies/';
export function matchLink(g) {
  const code = [
    4,
    g.mode === 'duel' ? 1 : 0,
    g.map,
    g.skin,
    g.level,
    g.field.round,
    g.cats[1].id,
    g.player.kos,
    Math.round(g.elapsed * 90),
  ].join('.');
  return publicHome + '?fight=' + code;
}
export function readChallenge(code) {
  if (typeof code !== 'string' || !/^4\.[01](?:\.\d{1,7}){7}$/.test(code)) return;
  const [, solo, map, skin, level, round, rival, kos, ticks] = code.split('.').map(Number);
  const mode = solo ? 'duel' : 'battle';
  if (
    map > 3 ||
    level > 2 ||
    !validSkin(skin) ||
    !validSkin(rival) ||
    skin === rival ||
    kos > 3 ||
    ticks < 1 ||
    ticks > 90 * 76 ||
    round > 1000000
  )
    return;
  const ids = lineup(skin, map, mode, [], round, rival).slice(0, solo ? 2 : 4);
  if (ids[1] !== rival) return;
  return { mode, map, skin, level, round, rival, kos, ticks, ids };
}
export function target(x) {
  return x.kos === 3
    ? '比 ' + timeText(x.ticks / 90) + ' 更快拿下 3 次击倒'
    : '至少打出 ' + (x.kos + 1) + ' 次击倒';
}
export function surpassed(g, x) {
  return x.kos === 3 ? g.player.kos === 3 && Math.round(g.elapsed * 90) < x.ticks : g.player.kos > x.kos;
}
