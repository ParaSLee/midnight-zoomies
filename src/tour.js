import { coats, validSkin } from './coats.js';
import { rng } from './math.js';

// Local, per-cat checkpoints. A station result is immutable once recorded.
// A replay, a LAN rematch or an ordinary duel never owns a checkpoint.
export const skills = [
  {
    id: 'echo',
    name: '大嗓门',
    icon: 'noise',
    color: '#ffb84e',
    tip: '每喊 3 声，震开 1.6 米内的对手，基础伤害 18。',
  },
  {
    id: 'stomp',
    name: '千斤坠',
    icon: 'jump',
    color: '#ff9360',
    tip: '跳起落地，震飞 1 米内的对手，基础伤害 16。',
  },
  {
    id: 'parry',
    name: '借力打力',
    icon: 'fast',
    color: '#8ce0ff',
    tip: '完美闪避回 18 点生命，直接攒满怒气。',
  },
  {
    id: 'save',
    name: '咸鱼翻身',
    icon: 'fish',
    color: '#77ebbe',
    tip: '每站首次受到致命一击时，保住 32 点生命。',
  },
  { id: 'mint', name: '猫薄荷', icon: 'paw', color: '#eea7ff', tip: '每次满怒重击命中，回 25 点生命。' },
  {
    id: 'ram',
    name: '铁头功',
    icon: 'bolt',
    color: '#ff8796',
    tip: '正面冲刺撞飞对手，基础伤害 22，冷却 2 秒。',
  },
];
export const skillById = (id) => skills.find((s) => s.id === id);
const draw = (list, seed) => {
  const next = rng(seed);
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const n = Math.floor(next() * (i + 1));
    [copy[i], copy[n]] = [copy[n], copy[i]];
  }
  return copy;
};
const valid = (n) => Number.isSafeInteger(n) && n >= 0 && n < 1e9;
const number = (n) => (valid(n) ? n : 0);
function parseRun(run, skin) {
  if (
    !run ||
    !validSkin(skin) ||
    run.skin !== skin ||
    !valid(run.seed) ||
    !valid(run.start) ||
    run.start > 3 ||
    !valid(run.won) ||
    run.won >= 4 ||
    !valid(run.losses) ||
    !valid(run.ticks) ||
    !Array.isArray(run.picks) ||
    run.picks.length > run.won ||
    run.won - run.picks.length > 1 ||
    !run.picks.every(skillById) ||
    new Set(run.picks).size !== run.picks.length
  )
    return null;
  const { start, seed, won, losses, ticks, picks } = run;
  return { skin, start, seed, won, losses, ticks, picks: [...picks] };
}
export function trophy(settings, skin = settings.skin) {
  const box = settings.records['tour' + skin] || {};
  return {
    titles: number(box.titles),
    perfect: number(box.perfect),
    best: number(box.best),
    run: parseRun(box.run, skin),
  };
}
export function newTour(skin, start, seed = Math.floor(Math.random() * 900000000)) {
  return { skin, start, seed, won: 0, losses: 0, ticks: 0, picks: [] };
}
export function route(run) {
  const { skin, start, seed } = run;
  const maps = [
    start,
    ...draw(
      [0, 1, 2, 3].filter((i) => i !== start),
      seed + 1339
    ),
  ];
  const rivals = draw(
    coats.map((_, i) => i).filter((i) => i !== skin),
    seed + 27427
  );
  const powers = draw(['echo', 'parry', 'save', 'mint'], seed + 5477);
  return maps.map((map, i) => ({
    map,
    rival: rivals[i],
    level: [0, 1, 1, 2][i],
    opponent: i < 2 ? '' : powers[i - 2],
  }));
}
export function offers(run) {
  if (run.won >= 4 || run.picks.length >= run.won) return [];
  const options = draw(
    skills.filter((s) => !run.picks.includes(s.id)),
    run.seed + 18341 * run.won
  );
  if (run.won === 1 && !options.slice(0, 3).some((s) => s.id === 'echo')) options[2] = skillById('echo');
  return options.slice(0, 3);
}
export function proceed(settings, run, choice = '') {
  if (!parseRun(run, settings.skin)) return;
  const selectable = offers(run);
  if ((choice && !selectable.some((s) => s.id === choice)) || (!choice && selectable.length)) return;
  const updated = { ...run, picks: choice ? [...run.picks, choice] : run.picks };
  settings.records['tour' + run.skin] = { ...trophy(settings, run.skin), run: updated };
  return station(updated);
}
export function station(run) {
  const stop = route(run)[run.won];
  return {
    run,
    ...stop,
    goal: run.won === 3 ? 2 : 1,
    limit: run.won === 3 ? 60 : 40,
    round: (run.seed % 1009) * 4 + run.won,
  };
}
export function settle(settings, game) {
  const run = game.field.tour.run;
  const result = trophy(settings, run.skin);
  const won = game.player.card.rank === 1;
  const next = {
    ...run,
    won: run.won + Number(won),
    losses: run.losses + Number(!won),
    ticks: run.ticks + Math.round(game.elapsed * 90),
  };
  const champion = next.won === 4;
  const best = champion && (!result.best || next.ticks < result.best);
  if (champion) {
    result.titles++;
    if (!next.losses) result.perfect++;
    if (best) result.best = next.ticks;
  }
  result.run = champion ? null : next;
  settings.records['tour' + run.skin] = result;
  return { won, champion, best, run: next, record: result };
}
