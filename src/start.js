// Pages only. This is the same menu the running game uses. Selections made
// while the GPU warms up are handed to main() exactly once.
import { coats } from './coats.js';
import { stills } from './stills.js';
import { places } from './places.js';
import { icon } from './art.js';
import { menuFrame, selectPlace, showCoat, placeGrid, tourDoor, tool } from './menu.js';

const $ = (id) => document.getElementById(id);
const root = $('overlay');
const loader = $('load');
const url = new URL(location.href);
const linked = /^#(?:room=|MZ3)/.test(url.hash) || url.searchParams.has('fight');
let saved;
try {
  saved = JSON.parse(localStorage.getItem('midnight-zoomies.v1'));
} catch {}
const named = coats.findIndex((c) => c.name === url.searchParams.get('cat'));
const valid = (list, id) => Number.isInteger(id) && !!list[id];
const start = {
  skin: named >= 0 ? named : valid(coats, saved?.skin) ? saved.skin : 0,
  map: valid(places, saved?.map) ? saved.map : 0,
  records: saved?.records || {},
  level: saved?.level ?? 1,
  laps: saved?.laps ?? 1,
  cmd: '',
  muted: saved?.muted === true || (saved?.sound === false && saved?.music === false),
  handoff() {
    root.removeEventListener('click', click);
    window.removeEventListener('keydown', key);
    delete root.dataset.fastStart;
    delete window.quickMenu;
    loader.hidden = false;
  },
};
const picture = document.createElement('img');
picture.alt = '';
picture.className = 'loadingShot starterShot';
picture.fetchPriority = 'high';
picture.src = stills[start.skin];
function coat() {
  showCoat(root, start.skin);
  $('tourDoor').innerHTML = tourDoor(start);
  if (!picture.src.endsWith(stills[start.skin].replace('./', ''))) picture.src = stills[start.skin];
}
function mute() {
  const button = root.querySelector('[data-cmd="volume"]');
  button.setAttribute('aria-label', start.muted ? '打开声音' : '关闭声音');
  button.innerHTML = icon(start.muted ? 'mute' : 'vol');
}
function openMap() {
  start.cmd = 'maps';
  $('modal').hidden = false;
  $('menu').inert = true;
  $('modal').innerHTML =
    `<section role="dialog" aria-modal="true" aria-label="选择地图" class="sheet sheet-maps">
    ${tool('close', 'x', '关闭', 'close')}<p class="eyebrow">LOCATIONS</p><h2>选择地图</h2>${placeGrid(start)}</section>`;
}
function back() {
  $('menu').inert = false;
  $('modal').hidden = true;
  $('modal').replaceChildren();
  start.cmd = '';
}
function choose(cmd) {
  const [what, arg] = cmd.split('-');
  const id = Number(arg);
  if (what === 'close') return back();
  if (what === 'maps') return openMap();
  if (what === 'map' && valid(places, id)) {
    start.map = id;
    selectPlace(start);
    return back();
  }
  if (what === 'skin' && valid(coats, id)) {
    start.skin = id;
    start.picked = true;
    if (named >= 0) {
      url.searchParams.delete('cat');
      try {
        history.replaceState(null, '', url.href);
      } catch {}
    }
    return coat();
  }
  if (what === 'volume') {
    start.muted = !start.muted;
    start.changedVolume = true;
    return mute();
  }
  if (what === 'full') {
    const full = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.();
    full?.catch(() => {});
    return;
  }
  // Keep a trusted touch gesture on mobile while the audio module is in flight.
  if (!start.audio && !start.muted) {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      start.audio = new Context();
      start.audio.resume().catch(() => {});
    } catch {}
  }
  start.cmd = cmd;
  $('menu').inert = true;
  const mode = {
    battle: '猫咪大乱斗',
    duel: '单挑',
    free: '探索',
    race: '竞速',
    net: '好友联机',
    tour: '猫王巡回赛',
    help: '玩法说明',
    settings: '游戏设置',
  }[cmd];
  $('modal').hidden = false;
  $('modal').innerHTML = `<section class="sheet entrance" role="status">
    ${tool('close', 'x', '取消', 'close')}
    <p class="eyebrow">${coats[start.skin].name}　 /　${places[start.map].name}</p>
    <h2>${mode || '午夜猫车'}</h2>
    <div class="netMeter"></div>
    <span id="bootStatus">正在准备场景…</span>
  </section>`;
}
function click(e) {
  const cmd = e.target.closest('[data-cmd]')?.dataset.cmd;
  if (cmd) choose(cmd);
}
function key(e) {
  if (e.repeat || e.isComposing) return;
  if (e.key === 'Escape') back();
  else if (e.key === 'Enter' && !start.cmd && !e.target.closest('button')) choose('battle');
}
if (!linked) {
  root.innerHTML = menuFrame();
  root.prepend(picture);
  coat();
  selectPlace(start);
  mute();
  root.addEventListener('click', click);
  window.addEventListener('keydown', key);
  loader.hidden = true;
  root.dataset.fastStart = '';
  window.quickMenu = start;
} else loader.prepend(picture);

// WebKit can retain a failed modulepreload for the remainder of the tab,
// even after a navigation to ?lite=1. On an explicit retry, refresh the
// entry point AND its imports, without reloading unrelated maps or audio.
function loadGame({ core, overhead, graphics }) {
  const entry = core[0],
    key = 'midnight-retry.' + entry;
  const lite =
    document.body.classList.contains('lite') ||
    !window.WebGL2RenderingContext ||
    url.searchParams.get('lite') === '1';
  let retry = Number(url.searchParams.get('retry'));
  try {
    retry = Number(sessionStorage.getItem(key)) || retry;
  } catch {}
  const suffix = Number.isSafeInteger(retry) && retry > 0 ? '?retry=' + retry : '';
  if (suffix && HTMLScriptElement.supports?.('importmap')) {
    const map = document.createElement('script');
    map.type = 'importmap';
    const imports = {};
    for (const file of [...core, ...overhead, ...graphics]) imports[file] = file + suffix;
    map.textContent = JSON.stringify({ imports });
    document.head.append(map);
  }
  window.addEventListener('game-retry', (event) => {
    const stamp = Date.now();
    try {
      sessionStorage.setItem(key, String(stamp));
    } catch {
      event.detail.searchParams.set('retry', String(stamp));
    }
  });
  for (const file of [...core, ...(lite ? overhead : graphics)]) {
    const hint = document.createElement('link');
    hint.rel = 'modulepreload';
    hint.href = file + suffix;
    document.head.append(hint);
  }
  const app = document.createElement('script');
  app.type = 'module';
  app.src = entry + suffix;
  app.onerror = () => window.dispatchEvent(new Event('game-load-failed'));
  document.head.append(app);
}
loadGame(__MODULES__);
