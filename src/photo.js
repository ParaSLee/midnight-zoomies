import { Vector3 } from 'three';
import { clamp } from './math.js';
import { solids, maps } from './level.js';
import { framePhoto, portraitVolumes } from './camera.js';
import { coats } from './coats.js';
import { icon } from './art.js';

const profiles = [
  { title: '全身', distance: 1.59, length: 39, angle: 2.095, elevation: 0.113 },
  { title: '特写', distance: 0.677, length: 62, angle: 2.983, elevation: 0.029 },
  { title: '合影', distance: 2.691, length: 31, angle: 0.66, elevation: 0.268 },
];

const btn = (id, text, extra = '') =>
  '<button type="button" data-action="' + id + '" ' + extra + '>' + text + '</button>';
export class PhotoMode {
  constructor(view, game, touch, invalidate, exit) {
    this.view = view;
    this.game = game;
    this.samples = portraitVolumes(game);
    this.exit = exit;
    this.invalidate = invalidate;
    const root = (this.root = document.createElement('section'));
    root.id = 'studio';
    root.setAttribute('aria-label', '拍照模式');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    const title = maps[game.map].name + ' · ' + coats[game.skin].name;
    this.filename =
      '午夜猫车-' +
      title.replace(' · ', '-') +
      '-' +
      new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) +
      '.jpg';
    root.innerHTML = `
    <div class="orbit" aria-label="拖动旋转镜头"></div>
    <div class="photoHeader">
      ${btn('done', icon('prev') + '返回')}
      <b>${title}</b>
      ${btn('reset', icon('restart') + '重置')}
    </div>
    <div class="photoBody">
      <div class="lens">
        <label>焦距 <input id="focal" aria-label="镜头焦距" min="22" max="92" type="range"><output></output></label>
        ${btn('aperture', '背景虚化', 'aria-pressed="true"')}
      </div>
      <div class="photoActions">
        <div class="presets">${profiles.map((m, i) => btn(i, m.title)).join('')}</div>
        ${btn('capture', icon('camera'), 'aria-label="拍照" title="拍照"')}
      </div>
    </div>
    <div class="photoHint" role="status">拖动旋转 · ${touch ? '双指缩放' : '滚轮变焦 · 空格拍照'}</div>
    <div class="photoProof" hidden>
      <img alt="${title}">
      <div>
        ${btn('again', '重新取景')}
        <a download="${this.filename}">保存照片</a>
      </div>
      ${touch ? '<span>也可以长按照片保存</span>' : ''}
    </div>`;
    document.body.appendChild(root);
    const query = (s) => root.querySelector(s);
    const proof = (this.proof = query('.photoProof'));
    const range = (this.range = query('input'));
    this.blur = true;
    this.fingers = new Map();
    this.set(0);
    const drag = query('.orbit');
    const span = () => {
      const [a, b] = this.fingers.values();
      return a && b ? Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
    };
    drag.onpointerdown = (e) => {
      if (e.button !== 0) return;
      drag.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    drag.onpointerup =
      drag.onpointercancel =
      drag.onlostpointercapture =
        (e) => this.fingers.delete(e.pointerId);
    drag.onpointermove = (e) => {
      const p = this.fingers.get(e.pointerId);
      if (!p) return;
      const before = span();
      const k = 3.81 / Math.max(320, Math.min(innerWidth, innerHeight));
      if (!before) {
        this.angle -= (e.clientX - p.x) * k;
        this.elevation = clamp(this.elevation + (e.clientY - p.y) * k * 0.622, -0.46, 1.406);
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (before) this.zoom((this.focal * span()) / before);
      invalidate();
    };
    drag.onwheel = (e) => {
      e.preventDefault();
      this.zoom(this.focal * Math.exp(clamp(-e.deltaY * 0.00168, -0.41, 0.41)));
    };
    range.oninput = () => this.zoom(Number(range.value));
    root.onclick = (e) => {
      const action = e.target.closest('button')?.dataset.action;
      if (action === undefined) return;
      if (action === 'done') exit();
      else if (action === 'reset') this.set(this.index);
      else if (action === 'capture') this.capture();
      else if (action === 'again') this.again();
      else if (action === 'aperture') {
        this.blur = !this.blur;
        e.target.closest('button').setAttribute('aria-pressed', String(this.blur));
        invalidate();
      } else this.set(Number(action));
    };
    this.keydown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const key = e.code;
      if (key === 'Escape' || key === 'KeyG') {
        e.preventDefault();
        if (!e.repeat) proof.hidden ? exit() : this.again();
        return;
      }
      if (!proof.hidden || (e.target === range && key.startsWith('Arrow'))) return;
      if (key === 'Space' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        if (!e.repeat) this.capture();
      } else if (key.startsWith('Arrow')) {
        e.preventDefault();
        this.angle += key === 'ArrowLeft' ? 0.096 : key === 'ArrowRight' ? -0.096 : 0;
        this.elevation = clamp(
          this.elevation + (key === 'ArrowUp' ? 0.052 : key === 'ArrowDown' ? -0.052 : 0),
          -0.46,
          1.406
        );
        invalidate();
      }
    };
    window.addEventListener('keydown', this.keydown);
    root.tabIndex = -1;
    root.focus({ preventScroll: true });
  }
  set(index) {
    const p = profiles[index];
    this.index = index;
    this.angle = this.game.player.angle + p.angle;
    this.elevation = p.elevation;
    for (const button of this.root.querySelectorAll('.presets button'))
      button.setAttribute('aria-pressed', String(Number(button.dataset.action) === index));
    this.zoom(p.length);
  }
  zoom(focal) {
    this.focal = clamp(focal, 22, 92);
    this.range.value = Math.round(this.focal);
    this.root.querySelector('output').textContent = this.range.value + ' mm';
    this.invalidate();
  }
  frame(game) {
    const c = game.player;
    const { cam, g } = this.view;
    const head = this.view.cats[game.skin].head.localToWorld(new Vector3(0, 0.392, -0.253));
    const p = profiles[this.index];
    const target = new Vector3(c.x, c.y + 0.235 - c.nap * 0.128, c.z);
    if (this.index === 1) target.copy(head);
    else if (this.index === 0) target.lerp(head, 0.17);
    else target.y += 0.18;
    const q = framePhoto(target, this.angle, this.elevation, p.distance, solids, this.samples, c);
    target.set(q.tx, q.ty, q.tz);
    const eye = cam.position.set(q.x, q.y, q.z);
    cam.clearViewOffset();
    cam.lookAt(target);
    const radius = eye.distanceTo(target);
    const fit = Math.max(20.25, 27 / cam.aspect);
    // Compensate the field of view if a wall forced a shorter camera boom.
    cam.fov = clamp(
      (2 * Math.atan((0.5 * fit * p.distance) / (radius * this.focal)) * 180) / Math.PI,
      11,
      105
    );
    cam.updateProjectionMatrix();
    g.previousTime = -1;
    g.post.lens.value = radius * (1 - [0.036, 0.048, 0.014][this.index]);
    g.post.sharpness.value = this.blur
      ? Math.min(17, g.target.height * [0.0128, 0.021, 0.0064][this.index])
      : 0;
    g.post.fx.value.set(0, 0, 0);
    g.uniforms.mood.value = this.index === 1 ? 0.49 : 0.141;
    g.post.fade.value = 0;
  }
  capture() {
    if (this.pending || !this.proof.hidden) return;
    this.pending = true;
    this.invalidate();
  }
  finish(canvas) {
    if (!this.pending) return;
    this.pending = false;
    const token = (this.token = {});
    const receive = (blob) => {
      if (!this.root.isConnected || this.token !== token) return;
      if (!blob) {
        this.root.querySelector('.photoHint').textContent = '照片生成失败，请重试';
        return;
      }
      this.url = URL.createObjectURL(blob);
      this.proof.querySelector('img').src = this.url;
      this.proof.querySelector('a').href = this.url;
      this.proof.hidden = false;
      this.proof.querySelector('a').focus({ preventScroll: true });
    };
    // Read the back buffer in this frame. There is no permanently preserved
    // WebGL buffer and no second high-resolution scene on a phone.
    try {
      canvas.toBlob(receive, 'image/jpeg', 0.965);
    } catch {
      receive(null);
    }
  }
  again() {
    this.token = null;
    this.proof.hidden = true;
    this.proof.querySelector('img').removeAttribute('src');
    this.proof.querySelector('a').removeAttribute('href');
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.root.focus({ preventScroll: true });
  }
  dispose() {
    window.removeEventListener('keydown', this.keydown);
    this.again();
    this.root.remove();
  }
}
