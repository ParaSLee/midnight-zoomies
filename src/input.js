import { coats } from './coats.js';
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
  'KeyB',
  'KeyG',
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
    // Invitations may auto-join before a gesture. Unlock even when the
    // first interaction is on a passive part of the room or a key in it.
    const unlock = () => {
      if (!sound.ctx) sound.unlock();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, once: true });
    window.addEventListener(
      'touchend',
      () => {
        if (sound.ctx?.state !== 'running') sound.unlock();
      },
      { capture: true, once: true, passive: true }
    );
    const down = (e) => {
      if (ui.modal === 'net' || ui.modal === 'scoreboard') {
        if (e.code === 'Escape') command('net-back');
        return;
      }
      if (ui.modal === 'photo') return;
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
      if (e.code === 'KeyG' && !view.lite) {
        command('photo');
        return;
      }
      if (game.replay) {
        const op = {
          Escape: 'back',
          Space: 'toggle',
          KeyP: 'toggle',
          KeyV: 'angle',
          KeyB: 'film',
          KeyH: 'hide',
        }[e.code];
        if (op) command(op);
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (['help', 'settings', 'maps', 'mapError'].includes(ui.modal))
          command(game.mode === 'menu' ? 'close' : 'pause');
        else if (ui.modal === 'poster') command('scores');
        else if (ui.modal === 'invite') command('decline');
        else if (ui.modal === 'tour') command(game.phase === 'result' ? 'scores' : 'close');
        else if (ui.modal === 'rivals') command(game.phase === 'result' ? 'scores' : 'pause');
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
        if (e.code === 'Enter' || e.code === 'Space') command('battle');
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
          command('skin-' + ((game.skin + (e.code === 'ArrowRight' ? 1 : coats.length - 1)) % coats.length));
        return;
      }
      this.key.add(e.code);
      if (e.code === 'KeyC' && game.field) game.tap('dodge');
      if (actions[e.code]) game.tap(actions[e.code]);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', (e) => this.key.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => {
      if (ui.modal !== 'photo' && ui.modal !== 'net') e.preventDefault();
    });
    this.lastTap = null;
    window.addEventListener('pointerdown', (e) => {
      if (ui.modal === 'net' || ui.modal === 'photo' || e.button !== 0 || this.pointers.has(e.pointerId))
        return;
      const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (game.replay) {
        if (!e.target.closest('button[data-cmd]')) command('hide');
        return;
      }
      if (touch && !ui.touch) {
        ui.touch = true;
        if (game.mode !== 'menu' && ui.cache && !ui.modal && game.phase !== 'inspect') {
          ui.cache.controls.innerHTML = ui.controls(game.mode === 'race');
          ui.cache.controls.hidden = false;
          ui.cache.callButton = ui.cache.controls.querySelector('.pad-meow');
          ui.root.classList.add('touch');
        }
      }
      if (ui.modal || game.paused || e.target.closest('button[data-cmd]')) return;
      const x = e.clientX,
        y = e.clientY;
      if (game.mode === 'menu') {
        const portrait = innerWidth / innerHeight < 1.03;
        if (
          Math.abs(x / innerWidth - (portrait ? 0.505 : 0.7)) < (portrait ? 0.39 : 0.218) &&
          Math.abs(y / innerHeight - (portrait ? 0.398 : 0.452)) < (portrait ? 0.172 : 0.326) &&
          view.pounce < 0.15
        ) {
          sound.unlock();
          view.pounce = 1;
          sound.preview(game.skin);
        }
        return;
      }
      this.sound.unlock();
      let target = e.target.closest('[data-press]');
      const floating =
        !target &&
        touch &&
        x < innerWidth * 0.472 &&
        y > innerHeight * 0.286 &&
        !ui.cache.controls.hidden &&
        !this.hold('stick');
      if (floating) target = document.getElementById('stick');
      if (target) {
        const name = target.dataset.press;
        if (this.hold(name)) return;
        e.preventDefault();
        const state = { name, target };
        this.pointers.set(e.pointerId, state);
        target.classList.add('active');
        if (name === 'stick') {
          // Keep a fixed origin for this finger. Never read layout on a drag.
          const r = target.getBoundingClientRect();
          const centerX = r.left + r.width * 0.5,
            centerY = r.top + r.height * 0.5;
          state.cx = floating ? x : centerX;
          state.cy = floating ? y : centerY;
          state.radius = Math.max(25, r.width * 0.39);
          if (floating) {
            const visibleX = clamp(x, r.width * 0.4, innerWidth * 0.477);
            const visibleY = clamp(y, r.height * 0.4, innerHeight - r.height * 0.416);
            target.style.transform =
              'translate3d(' + (visibleX - centerX) + 'px,' + (visibleY - centerY) + 'px,0)';
            ui.root.classList.add('steering');
          }
          this.stick(e, state);
        } else if (['jump', 'meow', 'paw', 'dodge'].includes(name)) game.tap(name);
      } else if (game.field && touch && x > innerWidth * 0.472 && game.phase === 'playing') {
        target = e.target;
        this.pointers.set(e.pointerId, { name: 'flick', target, x, y });
      } else if (game.mode === 'free' && game.phase === 'playing' && !this.hold('cam')) {
        target = e.target;
        this.pointers.set(e.pointerId, {
          name: 'cam',
          target,
          x,
          y,
          originX: x,
          originY: y,
          start: e.timeStamp,
          touch,
        });
      }
      if (target) {
        // Safari may have implicitly cancelled a finger during an orientation
        // change. In that case the window listeners still handle release.
        try {
          target.setPointerCapture?.(e.pointerId);
        } catch {}
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (game.mode === 'menu' && e.pointerType === 'mouse' && !ui.modal) {
        view.pointer.x = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1);
        view.pointer.y = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1);
      }
      const p = this.pointers.get(e.pointerId);
      if (!p || game.paused) return;
      if (p.name === 'stick') this.stick(e, p);
      if (p.name === 'flick' && !p.jumped && p.y - e.clientY > Math.max(28, Math.abs(p.x - e.clientX))) {
        p.jumped = true;
        game.tap('jump');
      }
      if (p.name === 'cam') {
        const k = p.touch ? clamp(3.4 / Math.min(innerWidth, innerHeight), 0.0056, 0.01) : 0.0052;
        if (p.touch && !p.dragging) {
          if (Math.hypot(p.originX - e.clientX, p.originY - e.clientY) < 4) return;
          p.dragging = true;
          this.lastTap = null;
        }
        game.orbit((e.clientX - p.x) * k, (e.clientY - p.y) * k * 0.64);
        p.x = e.clientX;
        p.y = e.clientY;
      }
    });
    window.addEventListener('pointerup', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (p?.name === 'cam' && p.touch && !p.dragging && e.timeStamp - p.start < 257) {
        const tap = this.lastTap;
        if (tap && e.timeStamp - tap.t < 314 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 39) {
          game.tap('center');
          this.lastTap = null;
        } else this.lastTap = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      }
      this.release(e.pointerId);
    });
    window.addEventListener('pointercancel', (e) => this.release(e.pointerId));
    window.addEventListener('lostpointercapture', (e) => {
      if (this.pointers.get(e.pointerId)?.target === e.target) this.release(e.pointerId);
    });
    window.addEventListener('orientationchange', () => this.clear());
  }
  hold(name) {
    for (const p of this.pointers.values()) if (p.name === name) return true;
    return false;
  }
  stick(e, state) {
    const x = (e.clientX - state.cx) / state.radius,
      z = (state.cy - e.clientY) / state.radius;
    const length = Math.hypot(x, z);
    const power = clamp((length - 0.102) / 0.898);
    const scale = power / Math.max(length, 0.001);
    this.pad.x = x * scale;
    this.pad.z = z * scale;
    this.pad.extend = length > 1.437;
    state.target.querySelector('span').style.transform =
      'translate3d(' + this.pad.x * 75 + '%,' + -this.pad.z * 75 + '%,0)';
  }
  release(id) {
    const p = this.pointers.get(id);
    if (!p) return;
    this.pointers.delete(id);
    if (p.name === 'stick') {
      this.pad = { x: 0, z: 0 };
      this.ui.root.classList.remove('steering');
      p.target.style.transform = '';
      p.target.querySelector('span').style.transform = '';
    }
    if (p.name !== 'cam') p.target.classList.remove('active');
    try {
      if (p.target.hasPointerCapture?.(id)) p.target.releasePointerCapture(id);
    } catch {}
  }
  clear() {
    this.key.clear();
    this.lastTap = null;
    this.pointers.forEach((_, id) => this.release(id));
    if (!this.game.replay) {
      this.game.pressed = {};
      this.game.player.jumpQueue = 0;
    }
  }
  read() {
    const keys = (...codes) => codes.some((code) => this.key.has(code));
    const x = clamp(
      Number(keys('KeyD', 'ArrowRight')) - Number(keys('KeyA', 'ArrowLeft')) + this.pad.x,
      -1,
      1
    );
    const z = clamp(Number(keys('KeyW', 'ArrowUp')) - Number(keys('KeyS', 'ArrowDown')) + this.pad.z, -1, 1);
    return {
      x,
      z,
      brake: z < -0.57,
      boost:
        keys('ShiftLeft', 'ShiftRight') ||
        this.hold('boost') ||
        (this.game.mode === 'race' ? z > 0.57 : !!this.pad.extend),
      meowHeld: keys('KeyF') || this.hold('meow'),
      pawHeld: keys('KeyE') || this.hold('paw'),
      nap: keys('KeyC') || this.hold('nap'),
    };
  }
}
