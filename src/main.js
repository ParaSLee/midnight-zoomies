import { maps, selectMap, recordKey, bounds } from './level.js';
import { readyTextures, releaseTextures } from './rig.js';
import { validSkin, coats } from './coats.js';
import { Game } from './game.js';
import { FrameBlend } from './interpolate.js';
import { Sound } from './sound.js';
import { Input } from './input.js';
import { Replay } from './replay.js';
import { Film } from './film.js';
import { UI } from './ui.js';
import { Party } from './net/party.js';
import { clamp } from './math.js';

const storeKey = 'midnight-zoomies.v1';
const query = new URLSearchParams(location.search);
const phone = matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 0 && innerWidth < 1100);
const settings = {
  sound: true,
  music: true,
  muted: false,
  night: true,
  skin: 0,
  map: 0,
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
settings.map = clamp(Math.round(settings.map), 0, maps.length - 1);
settings.skin = clamp(Math.round(settings.skin), 0, coats.length - 1);
// Opening a character link previews that cat without replacing a returning
// player's saved choice. Only an explicit pick changes the default.
let preferredSkin = settings.skin;
const preview = coats.findIndex((c) => c.name === query.get('cat'));
if (validSkin(preview)) settings.skin = preview;
settings.laps = clamp(Math.round(settings.laps), 1, 3);
settings.level = clamp(Math.round(settings.level), 0, 2);
settings.quality = query.get('quality') === 'low' ? 0 : clamp(Math.round(settings.quality), 0, 2);
if (Array.isArray(settings.records)) settings.records = {};
const loader = document.querySelector('#load');
function message(text, retry = false) {
  loader.querySelector('span').textContent = text;
  loader.classList.toggle('error', retry);
  loader.querySelector('button').hidden = !retry;
  loader.querySelector('#liteRetry').hidden = !retry || document.body.classList.contains('lite');
}
function showRetry() {
  if (!loader.isConnected) document.body.append(loader);
  message('画面暂时无法恢复。请检查浏览器的图形加速设置，或重新载入游戏。', true);
}
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify({ ...settings, skin: preferredSkin }));
  } catch {}
}

async function selectRenderer(game) {
  let canvas = document.querySelector('#view');
  // Trying the actual context catches browser policy, driver block lists and
  // exhausted context slots even if the WebGL2 constructor is still present.
  if (!__LITE__ && query.get('lite') !== '1' && window.WebGL2RenderingContext) {
    let g;
    try {
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
      });
      if (gl && !gl.isContextLost()) {
        const [{ Graphics }, { Director }, { PhotoMode }] = await Promise.all([
          import('./graphics.js'),
          import('./director.js'),
          import('./photo.js'),
        ]);
        g = new Graphics(canvas, settings.quality);
        const view = new Director(g);
        message('正在调整光影…');
        view.reset(game);
        await readyTextures();
        g.warm();
        view.frame(game, 0, 0);
        g.checkDevice();
        return { canvas, g, view, PhotoMode };
      }
    } catch (e) {
      console.warn('3D renderer unavailable. Starting top view.', e);
      releaseTextures(new Set());
      if (g) {
        g.renderer.dispose();
        g.renderer.forceContextLoss();
      }
    }
    // A canvas with a partially created context cannot switch to 2D.
    const other = canvas.cloneNode(false);
    canvas.replaceWith(other);
    canvas = other;
  }
  document.body.classList.add('lite');
  canvas.setAttribute('aria-label', '午夜猫车 · 俯视模式');
  const { Overhead } = await import('./overhead.js');
  const view = new Overhead(canvas, settings.quality);
  return { canvas, g: view, view };
}
async function main() {
  if (__DEV__) {
    const params = new URLSearchParams(location.search);
    if (params.has('map')) settings.map = maps[Number(params.get('map'))] ? Number(params.get('map')) : 0;
  }
  selectMap(settings.map);
  message('正在准备' + maps[settings.map].name + '…');
  const game = new Game();
  const { canvas, g, view, PhotoMode } = await selectRenderer(game);
  const sound = new Sound(settings);
  const sample = new FrameBlend();
  const tape = new Replay();
  let lastResult = null;
  const ui = new UI(command, settings, phone, !!view.lite);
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
  const party = new Party(game, settings, ui, controls, {
    home() {
      const mapChanged = game.map !== settings.map;
      reset();
      if (mapChanged)
        readyTextures()
          .then(() => {
            if (!lost && game.mode === 'menu') return g.warm();
          })
          .catch(showRetry);
      refresh = 2;
    },
    async prepare(round) {
      reset(round.mode, false, round);
      await readyTextures();
      if (lost || !game.multiplayer) return;
      await g.warm();
      if (lost || !game.multiplayer) return;
      render(0);
      g.checkDevice?.();
    },
    pause() {
      command('pause');
    },
    capture() {
      sample.capture(game);
    },
    received(first) {
      time = game.time;
      if (first) {
        acc = 0;
        previous = performance.now();
        if (party.guest && !lost) {
          // A fresh client must not blend from the empty starting grid to
          // an in-progress round, even if the room is currently paused.
          sample.reset(game);
          view.snap = true;
          render(0);
        }
        canvas.focus({ preventScroll: true });
      }
      if (first || game.paused || game.phase === 'result') refresh = 1;
    },
  });
  function apply() {
    if (g.budget.set(settings.quality)) g.resize();
    view.shake = settings.shake ? 1 : 0;
    if (g.lite) {
      g.bright = !settings.night;
      g.tips = settings.tips;
    } else g.uniforms.lightLevel.value = settings.night ? 0 : 1;
    if (game.paused) refresh = 2;
    sound.levels();
    ui.sound();
    ui.label();
    save();
  }
  game.onEvent = (e) => {
    if (e.type === 'reset') return;
    if (game.multiplayer) {
      if (e.type === 'result') return;
      party.collect(e);
      if (e.to >= 0 && e.to !== game.player.i) return;
    }
    view.effect(e);
    sound.event(e);
    ui.event(e, game);
    if (e.type === 'result') {
      if (game.replay) {
        endReplay();
        return;
      }
      const k = recordKey(e.stats),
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
    view.front = view.cinema = false;
    view.movie = null;
    controls.clear();
    ui.results(lastResult.stats, lastResult.improved);
  }
  function reset(mode = 'menu', replaying = false, round = null) {
    acc = 0;
    time = 0;
    controls.clear();
    if (replaying) tape.rewind();
    else {
      tape.clear();
      lastResult = null;
    }
    if (round) game.reset(mode, round.seats[0], round.laps, round.level, round.map, round.seats, round.seat);
    else game.reset(mode, settings.skin, settings.laps, settings.level, settings.map);
    game.replay = replaying;
    sample.reset(game);
    view.reset(game);
    view.movie = replaying ? new Film(tape.route) : null;
    view.cinema = replaying && settings.shake;
    if (mode === 'menu') ui.menu();
    else ui.begin(game, view.cinema);
    canvas.focus({ preventScroll: true });
    previous = performance.now();
  }
  let changing = false,
    lost = false,
    resizePending = false,
    recoveryTimer;
  let orientation = innerWidth > innerHeight;
  function scheduleResize() {
    const wide = innerWidth > innerHeight;
    if (orientation !== wide) {
      orientation = wide;
      controls.clear();
      view.photo?.fingers.clear();
    }
    resizePending = true;
  }
  const paint = () => new Promise(requestAnimationFrame);
  async function changeMap(id) {
    if (changing || game.mode !== 'menu' || !maps[id]) return;
    if (id === settings.map) {
      ui.close();
      return;
    }
    changing = true;
    controls.clear();
    const cover = document.createElement('div');
    cover.className = 'loadingMap';
    cover.setAttribute('role', 'status');
    cover.textContent = '正在进入' + maps[id].name + '…';
    document.body.append(cover);
    const prior = settings.map;
    try {
      await paint();
      await paint();
      settings.map = id;
      reset();
      await readyTextures();
      if (!lost) {
        await g.warm();
        render(0);
        g.checkDevice?.();
      }
      await paint();
      save();
    } catch (e) {
      console.error(e);
      settings.map = prior;
      try {
        reset();
        await readyTextures();
        await g.warm();
        render(0);
        g.checkDevice?.();
      } catch (restoreError) {
        console.error(restoreError);
        lost = true;
        showRetry();
        return;
      }
      ui.panel('mapError', '<p>请调低画质后重试，或继续游玩当前地图。</p>', '场景载入失败');
    } finally {
      cover.remove();
      previous = performance.now();
      changing = false;
    }
  }
  function takePhoto() {
    if (
      game.multiplayer ||
      !PhotoMode ||
      view.photo ||
      game.mode === 'menu' ||
      game.phase === 'result' ||
      (ui.modal && ui.modal !== 'pause')
    )
      return;
    controls.clear();
    game.paused = sound.paused = true;
    sound.levels();
    ui.modal = 'photo';
    ui.root.hidden = true;
    view.photo = new PhotoMode(
      view,
      game,
      ui.touch,
      () => {
        refresh = 1;
      },
      () => {
        view.photo.dispose();
        view.photo = null;
        g.previousTime = -1;
        ui.root.hidden = false;
        ui.modal = '';
        if (game.replay) ui.replayTools(true, view.front, view.cinema);
        else ui.pause(game);
        refresh = 1;
        previous = performance.now();
      }
    );
    refresh = 1;
  }
  function command(cmd) {
    if (changing || lost || view.photo) return;
    if (cmd !== 'pause' || !document.hidden) sound.unlock();
    if (cmd !== 'volume' && !cmd.startsWith('skin-')) sound.event({ type: 'click' });
    const [key, arg] = cmd.split('-');
    if (key === 'net') return party.command(cmd);
    if (party.loading) return;
    if (key === 'photo') return takePhoto();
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
      if (key === 'angle' || key === 'film') {
        view.front = key === 'angle' && !view.front;
        view.cinema = key === 'film' && !view.cinema;
        g.previousTime = -1;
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
      ui.replayTools(game.paused, view.front, view.cinema);
      return;
    }
    switch (key) {
      case 'renderer': {
        if (game.mode !== 'menu') break;
        const url = new URL(location.href);
        if (view.lite) url.searchParams.delete('lite');
        else url.searchParams.set('lite', '1');
        if (__LITE__) url.pathname = url.pathname.replace(/lite\.html$/, 'index.html');
        if (location.href === url.href) location.reload();
        else location.replace(url.href);
        break;
      }
      case 'maps':
        ui.mapsPanel();
        break;
      case 'map':
        return changeMap(Number(arg));
      case 'replay':
        if (lastResult && tape.size) reset('race', true);
        break;
      case 'race':
      case 'free':
        reset(key);
        break;
      case 'skin':
        if (!validSkin(Number(arg))) break;
        preferredSkin = settings.skin = Number(arg);
        if (query.has('cat')) {
          const url = new URL(location.href);
          url.searchParams.delete('cat');
          try {
            history.replaceState(null, '', url.href);
          } catch {}
          query.delete('cat');
        }
        ui.skin(settings.skin);
        save();
        game.reset('menu', settings.skin, settings.laps, settings.level, settings.map);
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
          if (party.guest) party.sendDrive(true);
          else {
            game.paused = true;
            if (party.host) party.publish();
          }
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
        if (!party.guest) {
          game.paused = false;
          if (party.host) party.publish();
        }
        ui.close();
        previous = performance.now();
        controls.clear();
        canvas.focus({ preventScroll: true });
        break;
    }
  }
  const rate = () => (view.cinema && game.phase === 'playing' ? view.movie.rate(game.elapsed) : 1);
  function advance(dt, read = controls.read()) {
    acc += dt;
    while (acc >= step - 1e-10) {
      if (game.phase === 'result') break;
      if (acc < 2 * step - 1e-10 && game.mode !== 'menu') sample.capture(game);
      if (game.replay) {
        const replayInput = tape.read(game);
        if (!replayInput) {
          endReplay();
          break;
        }
        game.step(step, replayInput);
      } else {
        const input = typeof read === 'function' ? read(game) : read;
        if (game.multiplayer) {
          game.step(step, input, party.inputs());
          party.afterStep();
        } else {
          if (game.mode === 'race' && !game.paused) tape.record(game, input);
          game.step(step, input);
        }
      }
      acc -= step;
    }
    time += dt;
  }
  function render(dt) {
    view.frame(sample.sample(game, party.guest && game.multiplayer ? party.alpha : acc / step), time, dt);
    if (view.photo) {
      view.photo.finish(canvas);
      return;
    }
    if (game.replay) ui.replayTime(tape.position, tape.size);
    else ui.update(game, view, dt);
  }
  function loop(now) {
    try {
      frame(now);
      requestAnimationFrame(loop);
    } catch (e) {
      // Do not spin an exception at display frequency if a driver rejects
      // a new program mid-run. Offer the offline-compatible top view.
      console.error(e);
      pauseFocus();
      showRetry();
    }
  }
  function frame(now) {
    if (changing || lost) return;
    if (resizePending) {
      g.resize();
      refresh = 2;
      resizePending = false;
    }
    const interval = (now - previous) * 0.001;
    let dt = clamp(interval, 0, 0.09);
    previous = now;
    if (party.loading) return;
    if (party.playing && party.guest) party.status();
    if (!testClock) sound.update(game);
    if (game.paused || game.phase === 'result' || document.hidden || testClock) {
      if (refresh > 0) {
        render(0);
        refresh--;
      }
      return;
    }
    if (!fixed) {
      if (g.budget.sample(interval)) g.resize();
      dt *= rate();
      if (party.playing && party.guest) {
        party.sendDrive();
        time = Math.min(time + dt, game.time + 0.06);
      } else advance(dt);
    }
    render(dt);
    frames++;
    real += clamp(interval, 0, 0.09);
    if (real >= 0.75) {
      fps = Math.round(frames / real);
      frames = 0;
      real = 0;
    }
  }
  function pauseFocus() {
    controls.clear();
    view.photo?.fingers.clear();
    if (party.guest) party.sendDrive(true);
    else if (
      !party.loading &&
      (!party.host || document.hidden || lost) &&
      game.mode !== 'menu' &&
      game.phase !== 'result' &&
      !game.paused
    )
      command('pause');
    sound.paused = true;
    sound.levels();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseFocus();
    else previous = performance.now();
  });
  window.addEventListener('blur', pauseFocus);
  window.addEventListener('pagehide', pauseFocus);
  window.addEventListener('pageshow', () => {
    scheduleResize();
    previous = performance.now();
  });
  window.addEventListener('resize', scheduleResize);
  window.visualViewport?.addEventListener('resize', scheduleResize);
  document.addEventListener('fullscreenchange', () => {
    ui.fullscreen();
    if (ui.modal === 'pause') ui.pause(game);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    if (g.lite) return;
    e.preventDefault();
    view.photo?.exit();
    if (party.host && party.playing) {
      game.paused = true;
      party.publish();
      ui.pause(game);
    }
    pauseFocus();
    lost = true;
    message('图形设备已断开，正在恢复画面…');
    if (!loader.isConnected) document.body.append(loader);
    clearTimeout(recoveryTimer);
    recoveryTimer = setTimeout(showRetry, 11200);
    g.loseDevice();
    releaseTextures();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (g.lite || !lost) return;
    clearTimeout(recoveryTimer);
    try {
      // Three re-creates GL resources before this listener runs. Restore
      // the sun depth pass and fill every offscreen target before resuming.
      g.budget.penalty = Math.max(g.budget.penalty, 1);
      g.budget.reset(2);
      g.resize();
      g.bake(view.home.root, bounds);
      g.warm();
      render(0);
      g.checkDevice();
      lost = false;
      previous = performance.now();
      loader.remove();
      refresh = 2;
    } catch (e) {
      console.error(e);
      showRetry();
    }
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
      party,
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
      rate,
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
  if (g.lite) await g.warm();
  if (!lost) {
    render(0);
    loader.remove();
  }
  previous = performance.now();
  party.openInvite();
  window.dispatchEvent(new Event('game-ready'));
  requestAnimationFrame(loop);
}

main().catch((error) => {
  console.error(error);
  message(
    /webgl|context/i.test(error.message)
      ? '这台设备没有提供 WebGL 2。请使用新版浏览器，开启硬件加速后再试。'
      : '场景载入失败。请检查设备内存，或在新版浏览器中重试。',
    true
  );
});
