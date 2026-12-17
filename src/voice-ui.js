import { icon, face } from './art.js';
import { coats } from './coats.js';
import { voiceGroups, voiceCount, takeFor, voiceChoice, rateFor } from './voices.js';

const get = (id) => document.getElementById(id);

// Browsing a page never changes the in-game loadout. An explicit choice
// follows you when you switch breeds or take a different seat online.
export function voicePanel(ui, game, sound) {
  const skin = game.skin;
  const library = (ui.library = {
    sound,
    skin,
    page: 0,
    current: ui.settings.voice || 1,
    back: game.mode === 'menu' ? 'close' : 'pause',
  });
  const tabs = voiceGroups.map(
    ([name], i) => `<button type="button" data-cmd="tab-${i}" aria-pressed="false">${name}</button>`
  );
  ui.panel(
    'voices',
    `
    <div class="vRole">${face(skin)}<div><b>${coats[skin].name}</b><span>42 句台词 · 54 段真猫录音</span></div>
    <button class="switch" data-cmd="audible"></button></div>
    <div class="vGroup">${tabs.join('')}</div>
    <div class="vGrid" id="takes" role="group" aria-label="点选试听"></div>
    <div class="vBottom">
      <div class="vRow"><span id="vCurrent" aria-live="polite"></span><b id="vu" aria-hidden="true"></b></div>
      <div class="vBtns"><button class="solid" data-cmd="shuffle">${icon('restart')}轮换</button>
        <button class="solid primary" data-cmd="pin"></button></div>
      <p>${ui.touch ? '轻点叫阵播放选定声音，按住持续喊老吴。按住「内个」也会连喊。' : '轻按 F 播放选定声音，长按连喊「老吴」。按住 R 连喊「内个」。'}</p>
    </div>`,
    '猫语库',
    `VOICE  /  ${voiceCount} 段可选`,
    library.back
  );
  sound.speech?.ready.then(() => {
    if (ui.library === library && sound.speech.failed) voiceMarks(ui);
  });
  voicePage(
    ui,
    voiceGroups.findIndex(([, start, end]) => library.current > start && library.current <= end)
  );
}

export function voicePage(ui, number) {
  if (ui.modal !== 'voices' || !voiceGroups[number]) return;
  const lib = ui.library;
  lib.page = number;
  const [, start, end] = voiceGroups[number];
  ui.root.querySelectorAll('.vGroup button').forEach((b, i) => b.setAttribute('aria-pressed', i === number));
  get('takes').innerHTML = Array.from({ length: end - start }, (_, i) => {
    const n = i + start + 1;
    const take = takeFor(lib.skin, n);
    const duration = (take.duration / rateFor(lib.skin, take)).toFixed(1);
    return `<button type="button" class="vTake" data-cmd="listen-${n}" title="试听 · ${duration} 秒">${icon('play')}<span>${take.text}</span><small>${('0' + n).slice(-2)}</small></button>`;
  }).join('');
  get('takes').scrollTop = 0;
  voiceMarks(ui);
}

export function voiceMarks(ui, playing = false) {
  if (ui.modal !== 'voices') return;
  const { settings: s, library: lib } = ui,
    { current, skin } = lib;
  const take = takeFor(skin, current);
  const failed = !lib.sound.speech || lib.sound.speech.failed;
  const audible = !failed && !s.muted && s.sound;
  const mute = ui.root.querySelector('[data-cmd="audible"]');
  mute.innerHTML = icon(audible ? 'vol' : 'mute') + (failed ? '语音不可用' : audible ? '有声' : '静音');
  mute.setAttribute('aria-pressed', audible);
  ui.root.querySelectorAll('.vTake').forEach((b) => {
    const n = Number(b.dataset.cmd.slice(7));
    b.setAttribute('aria-pressed', n === current);
    b.classList.toggle('pinned', s.voice === n);
  });
  get('vCurrent').textContent = failed
    ? '音频解码失败，仍可显示字幕'
    : (ui.touch ? '叫阵' : '轻按 F') + ' · ' + (s.voice ? takeFor(skin, s.voice).text : '不重复轮换');
  const pin = ui.root.querySelector('[data-cmd="pin"]');
  pin.innerHTML =
    icon(s.voice === current ? 'check' : 'pin') + (s.voice === current ? '已装备' : '装备') + ' ' + take.text;
  const b = get('vu');
  b.innerHTML = Array.from(
    { length: 29 },
    (_, i) =>
      '<i style="height:' + (12 + (take.jaw[Math.floor((take.jaw.length * i) / 29)] || 0) * 5.87) + '%"></i>'
  ).join('');
  b.getAnimations?.().forEach((a) => a.cancel());
  if (playing && audible)
    b.animate?.(
      [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }],
      (take.duration / rateFor(skin, take)) * 1000
    );
}

export function chooseVoice(ui, key, arg, sound, apply) {
  if (ui.modal !== 'voices') return;
  const s = ui.settings,
    lib = ui.library;
  if (key === 'tab') return voicePage(ui, Number(arg));
  if (key === 'listen') {
    const n = voiceChoice(Number(arg));
    if (!n) return;
    lib.current = n;
  } else {
    if (key === 'audible') {
      if (!s.sound || s.muted) {
        s.sound = true;
        s.muted = false;
      } else s.sound = false;
    } else if (key === 'pin' || key === 'shuffle') {
      s.voice = key === 'pin' ? lib.current : 0;
    } else return;
    apply();
  }
  if (key === 'listen' || key === 'audible') sound.preview(lib.skin, lib.current);
  voiceMarks(ui, key === 'listen');
}
