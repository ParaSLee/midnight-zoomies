import { face, icon, photo } from './art.js';
import { timeText } from './math.js';
import { coats } from './coats.js';
import { maps } from './level.js';
import { arenaList } from './battle.js';
import { resultBoard } from './match-ui.js';
import { newTour, offers, route, trophy, skillById, station } from './tour.js';

const names = (list) => list.map((id) => skillById(id).name).join(' · ');
const namesOf = ['首战', '第二站', '半决赛', '决赛'];
export function tourDoor(settings) {
  const { titles, run } = trophy(settings);
  return (
    icon(titles ? 'crown' : 'cup') +
    '<strong>猫王巡回赛</strong><small>' +
    (run ? '继续第 ' + (run.won + 1) + ' 站' : titles ? '夺冠 ' + titles + ' 次' : '四站闯关 · 自选绝招') +
    '</small>' +
    icon('next')
  );
}

function stops(run) {
  return (
    '<div class="stops">' +
    route(run)
      .map(
        ({ map, rival }, i) => `<div class="stop ${i < run.won ? 'won' : i === run.won ? 'live' : ''}">
    ${photo(map)}<small>0${i + 1} / ${maps[map].location}</small>
    ${face(rival)}<b>${coats[rival].name}</b>${i < run.won ? icon('check') : ''}
  </div>`
      )
      .join('') +
    '</div>'
  );
}

export function tourPanel(ui, fromScore = false) {
  const s = ui.settings,
    record = trophy(s);
  const run = (ui.pendingTour = record.run || newTour(s.skin, s.map));
  const picks = offers(run);
  const { map, rival, goal, opponent } = station(run);
  const arena = arenaList[map];
  const start = `<button class="solid primary tourStart" data-cmd="station">${icon('claw')}${record.run ? '继续挑战' : '开始挑战'} · ${coats[rival].name}${icon('next')}</button>`;
  const choices = `<div class="choices">${picks
    .map(
      ({ id, icon: ic, color, name, tip }) => `<button data-cmd="skill-${id}" style="--glint:${color}">
    <i>${icon(ic)}</i><b>${name}</b><span>${tip}</span><strong>选它开打 ${icon('next')}</strong>
    </button>`
    )
    .join('')}</div>`;
  const intro = `<p class="tourRule">先击倒对手 ${goal} 次过关，赢一站选一招。每只猫独立存档，失利可以重试。</p>`;
  const status = `<div class="tourStats">${face(run.skin)}
    <b>${coats[run.skin].name}</b><span>${record.titles} 冠 · ${record.perfect} 次全胜</span>
    <span>最快 ${record.best ? timeText(record.best / 90) : '--:--'}</span></div>`;
  ui.panel(
    'tour',
    `
    ${stops(run)}
    <div class="nextStop">
      <p><b>${namesOf[run.won]}</b> · ${arena.name}\u3000${arena.rule}</p>
      <p>${coats[rival].name} · ${coats[rival].trait}${opponent ? '\u3000绝招「' + skillById(opponent).name + '」' : ''}</p>
    </div>
    ${run.picks.length ? `<p class="talentsInHand">已学会\u3000${names(run.picks)}</p>` : ''}
    ${picks.length ? choices : intro + status + start}`,
    picks.length ? '选一招带到决赛' : '猫王巡回赛',
    'TOUR\u3000/\u3000' + (run.won + 1) + ' OF 4',
    fromScore ? 'scores' : 'close'
  );
}

export function tourResult(ui, game, card) {
  const { run, won, champion, best } = card;
  const title = champion
    ? run.losses
      ? '加冕猫王！'
      : '全胜猫王！'
    : won
      ? '拿下第 ' + run.won + ' 站！'
      : '再试一次！';
  const next = champion ? '再闯四站' : won ? '选绝招' : '再战一场';
  const line = champion
    ? `${coats[run.skin].name} · 第 ${card.record.titles} 冠 · ${timeText(run.ticks / 90)} ${best ? '\u3000新纪录' : ''}`
    : `${run.won} / 4 站 · ${run.losses} 次失利 · ${timeText(run.ticks / 90)}`;
  ui.panel(
    'result',
    `
    ${resultBoard(game, title)}
    ${stops(run)}
    <div class="tally">${line}</div>
    <div class="resultButtons">
      <button class="solid" data-cmd="home">${icon('home')}主页</button>
      <button class="solid" data-cmd="replay">${icon('video')}回放</button>
      <button class="solid primary" data-cmd="tour">${icon(champion ? 'cup' : 'next')}${next}</button>
    </div>`,
    '',
    '',
    ''
  );
}
