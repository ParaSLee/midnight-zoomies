import { PINNED, REACH, moveNames } from './moves.js';
import { icon, face } from './art.js';
import { coats } from './coats.js';
import { target } from './challenge.js';
import { skillById } from './tour.js';
import { leaderboard, threatening } from './battle.js';
import { clamp } from './math.js';

const captions = ['怒气 +38', '独占花阵 · 回血', '完美踩机 · 满怒', '球反弹了！'];
const rival = (c) => `<div class="foe" id="foe${c.i}" style="--coat:${coats[c.id].ink}">
  ${face(c.id)}<div><div class="nameTag">${coats[c.id].name}<strong id="win${c.i}"></strong></div>
  <div class="hpRail"><i id="rev${c.i}"></i><b id="hp${c.i}"></b></div>
  </div></div>`;
function bar(id, name, n) {
  return `<div class="combatMeter ${id}"><span>${name}</span><div class="hpRail">${id === 'hp' ? '<i id="rev' + n + '"></i>' : ''}<b id="${id}${n}"></b></div><strong id="val${id}"></strong></div>`;
}
export function instruments(g) {
  const n = g.player.i;
  const i = g.skin;
  return `<div class="vitals">
    <div class="crest">${face(i)}<strong id="mine">${coats[i].name}</strong></div>
    <div class="vitalBars">
    ${bar('hp', '生命', n)}${bar('fury', '怒气', n)}${bar('puff', '炸毛', n)}
    <div class="combatMeter energy">${icon('bolt')}<div class="hpRail"><b id="powerLeft"></b></div></div>
    </div>
  </div>${
    g.field
      ? `
    <div class="timeLeft">${icon('clock')}<b id="clockLeft">${g.field.limit}</b><span>${g.field.tour ? '抢 ' : '抢先 '}${g.field.goal} 击倒</span></div>
    ${
      g.field.tour
        ? `<div id="tourKit"><b>第 ${g.field.tour.run.won + 1} 站</b>${g.player.skills
            .map((id) => {
              const skill = skillById(id);
              return `<span aria-label="${skill.name}" style="color:${skill.color}" id="kit-${id}">${icon(skill.icon)}${id === 'echo' ? '<i id="volley">0/3</i>' : ''}</span>`;
            })
            .join('')}</div>`
        : ''
    }
    <div class="roster">${g.cats
      .filter((c) => c !== g.player)
      .map(rival)
      .join('')}</div>
    ${g.cats
      .filter((c) => c !== g.player)
      .map(
        (c) =>
          `<div class="edgeRival" id="edge${c.i}" hidden style="--coat:${coats[c.id].ink}">${icon('jump')}${coats[c.id].name}</div>`
      )
      .join('')}
    <div id="brace" hidden></div>
    <div class="combatTint" id="combatTint"></div>`
      : ''
  }`;
}

function ratio(el, n) {
  const v = Math.round(n * 10) * 0.001;
  if (el.fill === v) return;
  el.fill = v;
  el.style.transform = 'scaleX(' + v + ')';
}
function health(cache, c) {
  ratio(cache['hp' + c.i], c.hp);
  ratio(cache['rev' + c.i], c.hp);
  cache['hp' + c.i].parentElement.classList.toggle('low', c.hp <= 25);
}
function bearings(ui, c, p, view, used) {
  const mark = ui.cache['edge' + c.i],
    pt = view.project(c.x, c.y + 0.233, c.z);
  mark.hidden =
    !!c.out ||
    !ui.settings.tips ||
    (pt.visible && pt.x > 1 && pt.y > 0 && pt.x < innerWidth && pt.y < innerHeight);
  if (mark.hidden) return;
  // In both arena cameras north stays straight ahead. Anchor a name by
  // the nearest screen edge rather than turning the controls mid-swipe.
  const x = c.x - p.x,
    y = c.z - p.z;
  const farY = ui.touch ? 0.199 : 0.276,
    farX = 0.5 - 36 / innerWidth;
  const factor = Math.min(
    (farX * innerWidth) / Math.max(0.01, Math.abs(x)),
    (farY * innerHeight) / Math.max(0.01, Math.abs(y))
  );
  const tx = innerWidth * 0.5 + x * factor;
  let ty = innerHeight * 0.5 + y * factor;
  // Leave room for two or three opponents behind the same screen edge.
  const gap = clamp(Math.min(innerWidth * 0.023, innerHeight * 0.038), 24, 41);
  const side = ty < innerHeight * 0.5 ? 1 : -1;
  while (used.some((pos) => Math.abs(tx - pos.x) < 80 && Math.abs(ty - pos.y) < gap - 0.1)) ty += gap * side;
  used.push({ x: tx, y: ty });
  mark.style.transform = `translate(${Math.round(tx)}px,${Math.round(ty)}px) translate(-50%,-50%)`;
  mark.firstElementChild.style.transform = 'rotate(' + Math.atan2(x, -y) + 'rad)';
}
export function combatUpdate(ui, g, set, view) {
  const p = g.player,
    cache = ui.cache;
  health(cache, p);
  ratio(cache['fury' + p.i], p.fury);
  ratio(cache['puff' + p.i], p.puff);
  ratio(cache.powerLeft, p.stamina);
  set('valhp', p.hp);
  set('valfury', Math.floor(p.fury));
  set('valpuff', Math.floor(p.puff));
  cache.valfury.parentElement.classList.toggle('ready', p.fury >= 100);
  cache.valpuff.parentElement.classList.toggle('ready', p.puff >= 80);
  if (!g.field) return;
  if (g.field.tour) {
    if (cache.volley) set('volley', p.volley + '/3');
    cache['kit-save']?.classList.toggle('spent', p.rescued);
    cache['kit-ram']?.classList.toggle('spent', p.ramCD > 0);
  }
  const goal = g.field.goal;
  set('mine', p.kos + ' / ' + goal);
  const t = Math.max(0, Math.ceil(g.field.limit - g.elapsed));
  set('clockLeft', t);
  cache.clockLeft.classList.toggle('danger', t <= 10);
  const markers = [];
  for (const c of g.cats) {
    if (c === p) continue;
    bearings(ui, c, p, view, markers);
    health(cache, c);
    set('win' + c.i, c.kos + '/' + goal);
    const healthBar = cache['hp' + c.i];
    if (healthBar.dataset.hp !== String(c.hp)) {
      healthBar.dataset.hp = c.hp;
      healthBar.parentElement.setAttribute('aria-label', coats[c.id].name + ' · 生命 ' + c.hp);
    }
    cache['foe' + c.i].classList.toggle('down', !!c.out);
    cache['foe' + c.i].classList.toggle('primed', !!c.windup || c.move === REACH || c.fury >= 100);
  }
  cache.combatTint.style.opacity = p.out ? 0.32 : ui.settings.shake ? p.lastHit * 1.5 : 0;
  // Do not prompt for a dodge during an uninterruptible attack.
  const canDodge =
    !p.out &&
    !p.move &&
    !p.strikeLock &&
    !p.stunTime &&
    !p.flurry &&
    !p.evadeCD &&
    p.ground &&
    p.stamina >= 19;
  const danger = canDodge && g.cats.some((q) => threatening(p, q, 0.42));
  const pinned = p.move === PINNED;
  const canEscape = !p.evadeCD && p.stamina >= 15;
  // At most one actionable tip. Damage, health and cooldowns already have
  // their own visual channels, so avoid repeating the same number as a toast.
  let message = '';
  if (p.out) message = '起身 ' + Math.ceil(p.out) + ' s';
  else if (pinned && canEscape) message = ui.touch ? '点挣脱' : '按 C 挣脱';
  else if (!g.field.ending && !ui.toasts.length) {
    if (p.riposte) message = ui.touch ? '点攻击反击' : '按 E 反击';
    else if (danger && ui.settings.tips && g.elapsed < 12) message = ui.touch ? '闪避' : '按 C 闪避';
    else if (ui.settings.tips && g.elapsed < 3.4)
      message = g.field.contest ? '同场挑战 · ' + target(g.field.contest) : g.field.rule;
    else if (ui.settings.tips && g.elapsed < 8 && !p.dealt)
      message = ui.touch ? '按住攻击变招' : '按住 E 变招';
  }
  cache.brace.hidden = !message;
  if (message) set('brace', message);
  if (ui.touch) {
    const paw = cache.controls.querySelector('.pad-paw'),
      dodge = cache.controls.querySelector('.pad-dodge');
    paw?.classList.toggle('lit', p.fury >= 100 || p.riposte > 0);
    if (paw) {
      // Show what this one button is doing without adding another panel.
      const label = p.move && !pinned ? moveNames[p.move] : p.fury >= 100 ? '重击' : '攻击';
      if (paw.getAttribute('aria-label') !== label) {
        paw.setAttribute('aria-label', label);
        paw.querySelector('span').textContent = label;
      }
    }
    if (dodge) {
      const label = pinned ? '挣脱' : '闪避';
      if (dodge.getAttribute('aria-label') !== label) {
        dodge.setAttribute('aria-label', label);
        dodge.querySelector('span').textContent = label;
      }
    }
    dodge?.classList.toggle('ready', pinned ? canEscape : danger);
    dodge?.classList.toggle('charging', pinned ? !canEscape : !canDodge);
  }
}

export function fightEvent(ui, g, e) {
  const me = e.p === g.player,
    per = g.cats[e.attacker];
  if (e.type === 'talent') {
    const skill = skillById(e.kind);
    ui.toast(
      (me ? '' : coats[e.p.id].name + ' · ') + skill.name + '！',
      skill.icon,
      me ? 'golden' : 'danger',
      0.96
    );
  }
  if (e.type === 'damage') {
    const el = document.createElement('div');
    el.className = 'hitText' + (me ? ' hurt' : '') + (e.power ? ' heavy' : '');
    if (e.armored) el.innerHTML = icon('shield');
    el.append((e.power ? '重击 ' : e.kind === 'ball' ? '球击 ' : '') + '−' + e.amount);
    ui.cache.floating.append(el);
    ui.hits.push({ c: e.p, el, at: g.time, heavy: e.power || e.kind === 'ball' });
    if (ui.hits.length > 8) ui.hits.shift().el.remove();
  }
  if (e.type === 'clash' && (me || g.cats[e.other] === g.player))
    ui.toast('对掌！怒气 +19', 'claw', 'golden', 1.01);
  if (e.type === 'knockout') {
    const who = per ? (per === g.player ? '你' : coats[per.id].name) : '躲避球';
    ui.toast(who + ' 击倒了 ' + (me ? '你' : coats[e.p.id].name), 'claw', me ? 'danger' : 'golden', 1.64);
  }
  if (e.type === 'arena' && me) ui.toast(captions[g.map], 'bolt', 'golden', 1);
}

export function paintHits(ui, view, time) {
  const used = [];
  for (let i = ui.hits.length - 1; i >= 0; i--) {
    const h = ui.hits[i];
    const t = (time - h.at) / 0.689;
    if (t >= 1) {
      h.el.remove();
      ui.hits.splice(i, 1);
      continue;
    }
    const pt = view.speechPoint(h.c);
    h.el.hidden = !pt.visible;
    if (!h.el.hidden) {
      const side = pt.x > innerWidth * 0.5 ? 1 : -1;
      const off = Math.min(innerWidth * 0.197, innerHeight * 0.117);
      const margin = (h.heavy ? 3.1 : 1.97) * clamp(innerHeight * 0.036, 19, 40);
      const x = clamp(pt.x + side * off * (1.11 + 0.39 * t), margin, innerWidth - margin);
      const gap = innerHeight < 510 ? 19 : 28;
      let y = Math.max(60, pt.y + off * (1.31 - t * 0.52));
      for (let k = 0; k < used.length; k++) {
        const other = used.find((a) => Math.abs(x - a.x) < gap * 3.25 && Math.abs(y - a.y) < gap);
        if (!other) break;
        y = other.y + gap;
      }
      used.push({ x, y });
      const scale = ui.settings.shake ? 0.82 + 0.57 * Math.sin(Math.PI * clamp(t * 2.7)) : 1;
      h.el.style.opacity = clamp((1 - t) * 3.8);
      h.el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-50%) scale(${scale})`;
    }
  }
}

export function resultBoard(g, title) {
  const order = leaderboard(g),
    p = g.player;
  const winner = order[0];
  const name = coats[winner.id].name;
  return `<div class="resultHead">
    <div class="resultCat">${face(winner.id)}${icon('crown')}</div>
    <div><p class="eyebrow">${g.field.name} · ${g.elapsed.toFixed(1)} 秒</p>
    <h2>${title || (winner === p ? (p.defeats === 0 ? '一爪未倒！' : '这局你最凶！') : name + '拿下擂台')}</h2></div>
    </div>
    <div class="fightRank">
      <div><span>名次</span><span>选手</span><span>击倒</span><span>伤害</span><span>倒地</span></div>
      ${order.map((c, i) => `<div class="${c === p ? 'localCat' : ''}"><b>${i + 1}</b><span>${face(c.id)}${coats[c.id].name}${c === p ? '<small>你</small>' : ''}</span><b>${c.kos}</b><span>${c.dealt}</span><span>${c.defeats}</span></div>`).join('')}
    </div>`;
}
