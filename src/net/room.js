import { coats, validSkin } from '../coats.js';
import { maps } from '../level.js';
import { difficulty } from '../game.js';

export const roomModes = [
  ['battle', '乱斗'],
  ['duel', '单挑'],
  ['free', '探索'],
  ['race', '竞速'],
];
export function availableModes(count) {
  return count > 2 ? roomModes.filter(([mode]) => mode !== 'duel') : roomModes;
}

export function addMember(members, id, requested) {
  if (!Number.isInteger(id) || id < 0 || id >= 4) return;
  const current = members.find((m) => m.id === id);
  if (current) {
    current.online = true;
    return current;
  }
  const available = (i) => !members.some((m) => m.skin === i);
  const skin =
    validSkin(requested) && available(requested) ? requested : coats.findIndex((_, i) => available(i));
  const member = { id, skin, online: true };
  members.push(member);
  members.sort((a, b) => a.id - b.id);
  return member;
}
export function changeCat(members, id, skin) {
  const m = members.find((u) => u.id === id);
  if (!m || !validSkin(skin) || members.some((u) => u.skin === skin)) return false;
  m.skin = skin;
  return true;
}

// Network numbers never serve as arbitrary DOM commands or map indices.
// Rebuild the room descriptor from known fields on the receiving side.
export function parseRoom(data, id) {
  const { members, config } = data;
  if (
    !Array.isArray(members) ||
    members.length > 4 ||
    members[0]?.id !== 0 ||
    !members.some((m) => m.id === id)
  )
    throw new Error('座位信息无效');
  const list = [];
  for (const { id, skin, online } of members) {
    if (
      !Number.isInteger(id) ||
      id < 0 ||
      id >= 4 ||
      !validSkin(skin) ||
      typeof online !== 'boolean' ||
      list.some((m) => m.id >= id || m.skin === skin)
    )
      throw new Error('猫咪信息无效');
    list.push({ id, skin, online });
  }
  const { mode, map, level, laps } = config;
  if (
    !availableModes(list.length).some(([key]) => key === mode) ||
    !Number.isInteger(map) ||
    !maps[map] ||
    !Number.isInteger(laps) ||
    laps < 1 ||
    laps > 3 ||
    !Number.isInteger(level) ||
    !difficulty[level]
  )
    throw new Error('房间设置无效');
  return { members: list, config: { mode, map, level, laps } };
}
