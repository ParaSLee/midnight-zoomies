import { Graphics } from './graphics.js';
import { Game } from './game.js';
import { Director } from './director.js';
import { Sound } from './sound.js';
import { Input } from './input.js';
import { Replay } from './replay.js';
import { UI } from './ui.js';
import { clamp } from './math.js';

const storeKey = 'midnight-zoomies.v1';
const phone = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 0 && innerWidth < 1100);
const settings = {
  sound: true,
  music: true,
  muted: false,
  night: true,
  skin: 0,
  laps: 1,
  level: 1,
  quality: phone ? 1 : 2,
  shake: !matchMedia('(prefers-reduced-motion:reduce)').matches,
  tips: true,
  records: {},
};
try {
  const saved = JSON.parse(localStorage.getItem(storeKey));
  if (saved && typeof saved === 'object') {
    for (const key of Object.keys(settings)) {
      if (typeof settings[key] === typeof saved[key] && saved[key] !== null) settings[key] = saved[key];
    }
  }
} catch {}
settings.skin = clamp(Math.round(settings.skin), 0, 3);
settings.laps = clamp(Math.round(settings.laps), 1, 3);
settings.level = clamp(Math.round(settings.level), 0, 2);
settings.quality = clamp(Math.round(settings.quality), 0, 2);
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(settings));
  } catch {}
}

function main() {
  const canvas = document.querySelector('#view');
  const g = new Graphics(canvas);
  const view = new Director(g);
  const sound = new Sound(settings);
  const game = new Game();
  const tape = new Replay();
  let lastResult = null;
  const ui = new UI(command, settings, phone);
  const controls = new Input(game, view, ui, sound, command);
  let previous = 0,
    acc = 0,
    real = 0,
    frames = 0,
    time = 0,
    refresh = 0,
    fps = 0;
  let fixed = false,
    testClock = false;
  const step = 1 / 90;
  function apply() {
    const scale = [0.64, 0.829, 1][settings.quality];
    if (g.scale !== scale) {
      g.scale = scale;
      g.resize();
    }
    g.post.quality.value = settings.quality === 0 ? 0.55 : 1;
    view.shake = settings.shake ? 1 : 0;
    g.uniforms.lightLevel.value = settings.night ? 0 : 1;
    if (game.paused) refresh = 2;
    sound.levels();
    ui.sound();
    ui.label();
    save();
  }
  game.onEvent = (e) => {
    if (e.type === 'reset') return;
    view.effect(e);
    sound.event(e);
    ui.event(e, game);
    if (e.type === 'result') {
      if (game.replay) {
        endReplay();
        return;
      }
      const k = 'record' + e.stats.level + '_' + e.stats.laps,
        best = settings.records[k];
      const improved = !best || e.stats.time < best;
      if (improved) {
        settings.records[k] = e.stats.time;
        save();
      }
      lastResult = { stats: e.stats, improved };
      controls.clear();
      ui.results(e.stats, improved);
    }
  };
  function endReplay() {
    game.replay = false;
    game.phase = 'result';
    game.paused = false;
    view.front = false;
    controls.clear();
    ui.results(lastResult.stats, lastResult.improved);
  }
  function reset(mode = 'menu', replaying = false) {
    acc = 0;
    time = 0;
    controls.clear();
    if (replaying) tape.rewind();
    else {
      tape.clear();
      lastResult = null;
    }
    game.reset(mode, settings.skin, settings.laps, settings.level);
    game.replay = replaying;
    view.reset(game);
    if (mode === 'menu') ui.menu();
    else ui.begin(game);
    canvas.focus({ preventScroll: true });
    previous = performance.now();
  }
  function command(cmd) {
    if (cmd !== 'pause' || !document.hidden) sound.unlock();
    if (cmd !== 'volume' && !cmd.startsWith('skin-')) sound.event({ type: 'click' });
    const [key, arg] = cmd.split('-');
    if (['laps', 'level', 'music', 'sound', 'shake', 'quality', 'tips', 'night'].includes(key)) {
      settings[key] = ['laps', 'level', 'quality'].includes(key) ? Number(arg) : !!Number(arg);
      if ((key === 'sound' || key === 'music') && settings[key]) settings.muted = false;
      apply();
      ui.root
        .querySelectorAll('[data-cmd^="' + key + '-"]')
        .forEach((el) => el.setAttribute('aria-pressed', el.dataset.cmd === cmd ? 'true' : 'false'));
      return;
    }
    if (game.replay) {
      if (key === 'back') {
        endReplay();
        return;
      }
      if (key === 'angle') {
        view.front = !view.front;
        view.snap = true;
        refresh = 1;
      }
      if (key === 'hide') {
        ui.replayToggle();
        return;
      }
      if (key === 'pause' || key === 'toggle') {
        game.paused = key === 'pause' || !game.paused;
        sound.paused = game.paused;
        sound.levels();
        previous = performance.now();
      }
      ui.replayTools(game.paused, view.front);
      return;
    }
    switch (key) {
      case 'replay':
        if (lastResult && tape.size) reset('race', true);
        break;
      case 'race':
      case 'free':
        reset(key);
        break;
      case 'skin':
        settings.skin = Number(arg);
        ui.skin(settings.skin);
        save();
        game.reset('menu', settings.skin);
        view.reset(game);
        view.pounce = 1;
        sound.event({ type: 'select', id: settings.skin });
        break;
      case 'restart':
        reset(game.mode);
        break;
      case 'home':
        reset('menu');
        break;
      case 'pause':
        if (game.phase !== 'result' && game.mode !== 'menu') {
          controls.clear();
          game.paused = true;
          ui.pause(game);
          sound.paused = true;
          sound.levels();
        }
        break;
      case 'help':
        ui.help(game.mode === 'menu' ? 'close' : 'pause');
        break;
      case 'settings':
        ui.settingsPanel(game.mode !== 'menu');
        break;
      case 'volume':
        if (!settings.sound && !settings.music) {
          settings.sound = true;
          settings.music = true;
          settings.muted = false;
        } else settings.muted = !settings.muted;
        apply();
        sound.event({ type: 'click' });
        break;
      case 'tasks':
        ui.taskClosed = !ui.taskClosed;
        ui.tasks(game, true);
        break;
      case 'full':
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case 'resume':
      case 'close':
        game.paused = false;
        ui.close();
        previous = performance.now();
        controls.clear();
        canvas.focus({ preventScroll: true });
        break;
    }
  }
  function advance(dt, read = controls.read()) {
    acc += dt;
    while (acc >= step) {
      if (game.phase === 'result') break;
      if (game.replay) {
        const replayInput = tape.read(game);
        if (!replayInput) {
          endReplay();
          break;
        }
        game.step(step, replayInput);
      } else {
        if (game.mode === 'race' && !game.paused) tape.record(game, read);
        game.step(step, read);
      }
      acc -= step;
    }
    time += dt;
  }
  function render(dt) {
    view.frame(game, time, dt);
    if (game.replay) ui.replayTime(tape.position, tape.size);
    else ui.update(game, view, dt);
  }
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = clamp((now - previous) * 0.001, 0, 0.09);
    previous = now;
    sound.update(game);
    if (game.paused || game.phase === 'result' || document.hidden || testClock) {
      if (refresh > 0) {
        render(0);
        refresh--;
      }
      return;
    }
    if (!fixed) advance(dt);
    render(dt);
    frames++;
    real += dt;
    if (real >= 0.75) {
      fps = Math.round(frames / real);
      frames = 0;
      real = 0;
    }
  }
  function pauseFocus() {
    controls.clear();
    if (game.mode !== 'menu' && game.phase !== 'result' && !game.paused) command('pause');
    sound.paused = true;
    sound.levels();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseFocus();
    else previous = performance.now();
  });
  window.addEventListener('blur', pauseFocus);
  window.addEventListener('resize', () => {
    g.resize();
    refresh = 2;
  });
  document.addEventListener('fullscreenchange', () => {
    ui.fullscreen();
    if (ui.modal === 'pause') ui.pause(game);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    pauseFocus();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    refresh = 3;
  });
  apply();
  reset();
  if (__DEV__) {
    const params = new URLSearchParams(location.search);
    if (params.has('skin')) command('skin-' + Number(params.get('skin')));
    if (params.get('mode')) reset(params.get('mode'));
    if (params.has('static')) {
      fixed = true;
      time = 1;
    }
    window.dev = {
      stats: () => ({
        ...g.stats(),
        fps,
        phase: game.phase,
        paused: game.paused,
        elapsed: game.elapsed,
        rank: game.rank,
        room: game.room,
      }),
      view,
      g,
      game,
      ui,
      reset,
      command,
      controls,
      settings,
      render,
      advance,
      sound,
      tape,
      freeze: (v = true) => {
        testClock = v;
      },
      run: (secs, input = {}) => {
        for (let i = 0; i < Math.round(secs * 90) && game.phase !== 'result'; i++)
          advance(step, typeof input === 'function' ? input(game) : input);
        render(0.099);
      },
    };
  }
  render(0);
  previous = performance.now();
  document.querySelector('#load').remove();
  requestAnimationFrame(loop);
}

try {
  main();
} catch (error) {
  console.error(error);
  document.querySelector('#load span').textContent = '3D 画面载入失败。请在启用硬件加速的新版浏览器中重试。';
}
