import { coats } from './coats.js';
import { stills } from './stills.js';
import { icon, face } from './art.js';
import { arenaList, leaderboard } from './battle.js';
import { maps } from './level.js';
import { difficulty } from './game.js';
import { timeText } from './math.js';
import { matchLink, target } from './challenge.js';
import { drawQR, copyField } from './net/codes.js';

export function invite(ui, preset) {
  const cats = preset.ids.slice(1);
  ui.panel(
    'invite',
    `
    <div class="versus">${face(preset.skin)}<strong>VS</strong>${cats.map(face).join('')}</div>
    <p class="matchup">${coats[preset.skin].name}\u3000对战\u3000${cats.map((i) => coats[i].name).join('、')}</p>
    <p class="tourRule">${maps[preset.map].name} · ${arenaList[preset.map].name} · ${difficulty[preset.level].title}难度</p>
    <p class="goalLine">${icon('cup')}${target(preset)}</p>
    <button class="solid primary" data-cmd="accept">${icon('claw')}接招</button>`,
    '同场挑战',
    'CHALLENGE\u3000/\u3000单人对战',
    'decline'
  );
}

function drawCard(g, art, code, goal) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1440;
  const ctx = c.getContext('2d', { alpha: false });
  const ink = '#f3f5ff',
    warm = '#ffce73',
    soft = '#adb9d3';
  const text = (str, x, y, size, color = ink, weight = 700, style = '') => {
    ctx.font =
      style + ' ' + weight + ' ' + size + 'px "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  };
  const base = '#111526';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, c.width, c.height);
  const w = 1392,
    h = (w * art.height) / art.width;
  ctx.drawImage(art, c.width - w, 0, w, h);
  const light = ctx.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, 'rgba(13,17,31,.49)');
  light.addColorStop(0.5, 'rgba(13,17,31,0)');
  light.addColorStop(0.9, 'rgba(17,21,38,.92)');
  light.addColorStop(1, base);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, c.width, h + 1);
  const rank = leaderboard(g).indexOf(g.player) + 1;
  ctx.shadowColor = '#08091d8e';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  text('午夜猫车', 62, 103, 59, warm, 900, 'italic');
  text('M I D N I G H T    Z O O M I E S', 65, 145, 19, ink, 800, 'italic');
  ctx.textAlign = 'right';
  text(g.mode === 'duel' ? '1  V  1' : 'B R A W L', 1018, 96, 26);
  ctx.textAlign = 'left';
  text('#' + String(rank).padStart(2, '0'), 57, 551, 136, warm, 900, 'italic');
  text(coats[g.skin].name, 62, 686, 112, ink, 890);
  ctx.shadowColor = 'transparent';
  text(coats[g.skin].breed, 64, 752, 35, soft, 600);
  const label = maps[g.map].location + '  /  ' + g.field.name;
  ctx.textAlign = 'right';
  text(label, 1018, 745, 36, warm, 740);
  ctx.textAlign = 'left';
  const rule = (y) => {
    ctx.fillStyle = '#364056';
    ctx.fillRect(66, y, 948, 2);
  };
  rule(803);
  const stats = [
    ['击倒', g.player.kos, 70],
    ['伤害', g.player.dealt, 277],
    ['倒地', g.player.defeats, 520],
    ['用时', timeText(g.elapsed), 720],
  ];
  for (const [name, n, x] of stats) {
    text(name, x, 899, 34, soft, 600);
    text(String(n), x, 1000, typeof n === 'number' ? 88 : 66, ink, 800);
  }
  rule(1067);
  text('同 场 挑 战', 68, 1172, 34, warm, 800);
  text(goal, 68, 1266, 45, ink, 750);
  text('扫码开打\u3000·\u3000' + difficulty[g.level].title + '难度', 68, 1354, 32, soft, 550);
  // Downsample the high-resolution QR with nearest neighbours, preserving
  // the four-module light border even after mobile image compression.
  ctx.imageSmoothingEnabled = false;
  const size = 250;
  ctx.drawImage(code, 1014 - size, 1130, size, size);
  return c.toDataURL('image/jpeg', 0.955);
}

export async function scorePoster(ui, game) {
  const link = matchLink(game);
  ui.panel(
    'poster',
    `
    <div class="posterView"><span>正在绘制战绩卡…</span><img hidden alt="可保存的战绩卡"><canvas hidden></canvas></div>
    <div class="posterInfo">
      <p class="eyebrow">CHALLENGE</p><h2>战绩卡</h2>
      <p>朋友扫码就能挑战这组对手。用手机可以长按图片保存。</p>
      <input id="challengeLink" aria-label="同场挑战链接" readonly>
      <div class="posterActions">
        <button class="solid" data-cmd="copyfight">${icon('copy')}复制链接</button>
        <button class="solid" id="shareFight" hidden>${icon('group')}邀人接招</button>
      </div>
      <a class="solid primary" hidden download="午夜猫车-${coats[game.skin].name}-${game.field.name}.jpg">保存战绩卡</a>
    </div>`,
    '',
    '',
    'scores'
  );
  const view = ui.root.querySelector('.posterView');
  const field = document.getElementById('challengeLink');
  const code = view.querySelector('canvas');
  const a = ui.root.querySelector('.posterInfo a');
  const pic = view.querySelector('img');
  const hint = view.querySelector('span');
  field.value = link;
  field.onclick = () => field.select();
  const goal = target({ kos: game.player.kos, ticks: Math.round(game.elapsed * 90) });
  // The system share sheet only gets the public challenge URL. A room code,
  // local address or other data in location.href must stay on this device.
  const share = document.getElementById('shareFight');
  const payload = {
    title: '午夜猫车 · ' + game.field.name,
    text: '我选了' + coats[game.skin].name + '。来试试这组对手，' + goal + '！',
    url: link,
  };
  if (navigator.share) {
    share.hidden = false;
    share.onclick = async () => {
      share.disabled = true;
      try {
        await navigator.share(payload);
      } catch (e) {
        if (e?.name !== 'AbortError') share.hidden = true;
      } finally {
        share.disabled = false;
      }
    };
  }
  try {
    const art = new Image();
    art.src = stills[game.skin];
    await Promise.all([art.decode(), drawQR(code, link)]);
    if (!view.isConnected) return;
    const url = drawCard(game, art, code, goal);
    a.href = pic.src = url;
    hint.hidden = true;
    a.hidden = pic.hidden = false;
  } catch {
    hint.textContent = '图片生成失败，仍可复制挑战链接';
  }
}
export async function copyFight() {
  const field = document.getElementById('challengeLink');
  if (!field) return;
  const button = document.querySelector('[data-cmd="copyfight"]');
  const ok = await copyField(field);
  if (button?.isConnected) button.textContent = ok ? '链接已复制' : '请长按链接复制';
}
