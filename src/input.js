import { clamp } from './math.js';
const actions = { Space: 'jump', KeyE: 'paw', KeyF: 'meow', KeyQ: 'center' };
const specials = new Set([
  'KeyW',
  'KeyD',
  'KeyS',
  'KeyA',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
  'ArrowDown',
  'ArrowUp',
  'ArrowRight',
  'ArrowLeft',
  'Enter',
  'Escape',
  'KeyP',
  'KeyV',
  'KeyH',
  ...Object.keys(actions),
]);
export class Input {
  constructor(game, view, ui, sound, command) {
    this.game = game;
    this.ui = ui;
    this.sound = sound;
    this.command = command;
    this.key = new Set();
    this.pointers = new Map();
    this.pad = { x: 0, z: 0 };
    const down = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !specials.has(e.code)) return;
      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        document.activeElement?.tagName === 'BUTTON' &&
        (game.phase === 'menu' || ui.modal || game.replay)
      )
        return;
      e.preventDefault();
      if (e.repeat) return;
      this.sound.unlock();
      if (game.replay) {
        const op = { Escape: 'back', Space: 'toggle', KeyP: 'toggle', KeyV: 'angle', KeyH: 'hide' }[e.code];
        if (op) command(op);
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (['help', 'settings'].includes(ui.modal)) command(game.mode === 'menu' ? 'close' : 'pause');
        else if (ui.modal === 'pause') command('resume');
        else if (ui.modal === 'result') command('home');
        else if (game.mode !== 'menu') command('pause');
        return;
      }
      if (ui.modal === 'result' && e.code === 'Enter') {
        command('restart');
        return;
      }
      if (ui.modal) return;
      if (game.mode === 'menu') {
        if (e.code === 'Enter' || e.code === 'Space') command('race');
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
          command('skin-' + ((game.skin + (e.code === 'ArrowRight' ? 1 : 3)) % 4));
        return;
      }
      this.key.add(e.code);
      if (actions[e.code]) game.tap(actions[e.code]);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', (e) => this.key.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointerdown', (e) => {
      if (game.replay) {
        if (!e.target.closest('button[data-cmd]')) command('hide');
        return;
      }
      if (e.pointerType === 'touch' && !ui.touch) {
        ui.touch = true;
        if (game.mode !== 'menu' && ui.cache && !ui.modal) {
          ui.cache.controls.innerHTML = ui.controls(game.mode === 'race');
          ui.root.classList.add('touch');
        }
      }
      if (game.mode === 'menu' || ui.modal || game.paused || e.target.closest('button[data-cmd]')) return;
      this.sound.unlock();
      const target = e.target.closest('[data-press]');
      if (target) {
        e.preventDefault();
        const name = target.dataset.press;
        this.pointers.set(e.pointerId, { name, target });
        target.classList.add('active');
        if (name === 'stick') this.stick(e, target);
        else if (name === 'jump' || name === 'meow' || name === 'paw') game.tap(name);
        if (target.setPointerCapture) target.setPointerCapture(e.pointerId);
      } else if (game.mode === 'free' && game.phase === 'playing') {
        this.pointers.set(e.pointerId, { name: 'cam', x: e.clientX, y: e.clientY });
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (game.mode === 'menu' && e.pointerType === 'mouse' && !ui.modal) {
        view.pointer.x = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1);
        view.pointer.y = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1);
      }
      let p = this.pointers.get(e.pointerId);
      if (!p || game.paused) return;
      if (p.name === 'stick') this.stick(e, p.target);
      if (p.name === 'cam') {
        const k = e.pointerType === 'mouse' ? 0.0052 : 0.008;
        game.orbit((e.clientX - p.x) * k, (e.clientY - p.y) * k * 0.64);
        p.x = e.clientX;
        p.y = e.clientY;
      }
    });
    const up = (e) => this.release(e.pointerId);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  stick(e, target) {
    const b = target.getBoundingClientRect(),
      x = (e.clientX - b.left - b.width / 2) / (b.width * 0.39),
      z = (b.top + b.height / 2 - e.clientY) / (b.height * 0.39);
    const l = Math.hypot(x, z),
      s = Math.max(1, l);
    this.pad = { x: l < 0.09 ? 0 : x / s, z: l < 0.09 ? 0 : z / s };
    target.querySelector('span').style.transform =
      'translate(' + this.pad.x * 75 + '%,' + -this.pad.z * 75 + '%)';
  }
  release(id) {
    const p = this.pointers.get(id);
    if (!p) return;
    if (p.name === 'stick') {
      this.pad = { x: 0, z: 0 };
      p.target.querySelector('span').style.transform = '';
    }
    p.target?.classList.remove('active');
    this.pointers.delete(id);
  }
  clear() {
    this.key.clear();
    this.pointers.forEach((_, id) => this.release(id));
    if (!this.game.replay) {
      this.game.pressed = {};
      this.game.player.jumpQueue = 0;
    }
  }
  read() {
    const keys = (...codes) => codes.some((code) => this.key.has(code));
    const hold = (name) => [...this.pointers.values()].some((p) => p.name === name);
    const x = clamp(Number(keys('KeyD', 'ArrowRight')) - Number(keys('KeyA', 'ArrowLeft')) + this.pad.x, -1, 1);
    const z = clamp(Number(keys('KeyW', 'ArrowUp')) - Number(keys('KeyS', 'ArrowDown')) + this.pad.z, -1, 1);
    return {
      x,
      z,
      brake: z < -0.57,
      boost: keys('ShiftLeft', 'ShiftRight') || hold('boost') || (this.game.mode === 'race' && z > 0.57),
      nap: keys('KeyC') || hold('nap'),
    };
  }
}
