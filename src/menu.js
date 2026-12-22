import { icon, logo, face, photo } from './art.js';
import { coats } from './coats.js';
import { trophy } from './tour.js';
import { places as maps, arenaList, recordKey } from './places.js';
import { timeText } from './math.js';
const $ = (q) => document.getElementById(q);
export const action = (cmd, ic, label, gold = false, tail = true) =>
  `<button type="button" class="action ${gold ? 'gold' : ''}" data-cmd="${cmd}"><span>${icon(ic)}<strong>${label}</strong>${tail ? icon(gold ? 'fast' : 'next') : ''}</span></button>`;
export const tool = (cmd, ic, name, cl = '') =>
  `<button type="button" aria-label="${name}" title="${name}" class="tool ${cl}" data-cmd="${cmd}">${icon(ic)}</button>`;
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

export function menuFrame() {
  return `
      <div id="menu" class="menu">
        <div class="shade"></div>
        <div class="menuTools">${tool('volume', 'vol', '声音开关')}${tool('help', 'help', '玩法说明')}${tool('settings', 'gear', '游戏设置')}${document.documentElement.requestFullscreen ? tool('full', 'full', '全屏') : ''}</div>
        <div class="menuBody">
          <h1>${logo()}</h1>
          <div class="modes">
            <button type="button" class="mapSelect" data-cmd="maps" id="selectMap" aria-label="选择地图"></button>
            <div class="fightModes">${action('battle', 'claw', '猫咪大乱斗', true, false)}${action('duel', 'bolt', '单挑', false, false)}</div>
            <button id="tourDoor" class="tourDoor" data-cmd="tour"></button>
            <div class="sideModes">
              ${action('race', 'flag', '竞速', false, false)}
              ${action('free', 'compass', '探索', false, false)}
              ${action('net', 'group', '联机', false, false)}
            </div>
          </div>
        </div>
        <div class="skinStrip" role="group" aria-label="选择猫咪">
          <div class="picks">${coats.map((c, i) => `<button type="button" data-cmd="skin-${i}" class="pick" aria-label="选择${c.breed}${c.name}" title="${c.name} · ${c.breed}">${face(i)}<i>${icon('check')}</i></button>`).join('')}</div>
          <div class="skinName"><b id="currentCat"></b><span id="breed"></span></div>
        </div>
        <div id="record"></div>
      </div>
      <div id="hud" hidden></div>
      <div id="modal" hidden></div>
      <div id="flash"></div>
    `;
}
export function showCoat(root, id) {
  root
    .querySelectorAll('.pick')
    .forEach((b, i) => b.setAttribute('aria-pressed', i === id ? 'true' : 'false'));
  $('currentCat').textContent = coats[id].name;
  $('breed').textContent = coats[id].breed;
}
export function placeGrid(s) {
  const choices = maps.map((m, i) => {
    const best = s.records[recordKey({ ...s, map: i })];
    return `<button type="button" class="location" data-cmd="map-${i}" aria-pressed="${s.map === i}">${photo(i)}
      <span class="timeOfDay">${m.time}</span>
      <span class="sceneName"><b>${m.name}</b><span>${m.location} · ${arenaList[i].name}</span></span>
      ${best ? '<small>' + icon('cup') + timeText(best) + '</small>' : ''}
      ${s.map === i ? '<i>' + icon('check') + '</i>' : ''}</button>`;
  });
  return '<div class="locations">' + choices.join('') + '</div>';
}
export function selectPlace(settings) {
  const m = maps[settings.map];
  $('selectMap').innerHTML =
    photo(settings.map) +
    `<span class="currentPlace"><b>${m.name}</b><span>${m.location} · ${arenaList[settings.map].name}</span></span><span class="change">切换地图</span>` +
    icon('next');
  $('selectMap').setAttribute('aria-label', '切换地图，当前为' + m.name);
}
