export const coats = [
  {
    name: '汤圆',
    trait: '见面先伸手',
    voice: 1,
    tail: 1.01,
    build: 1,
    breed: '奶牛猫',
    color: 0xf85745,
    ink: '#ff705e',
    eyes: '#b7cb66',
    base: '#fff5de',
    fur: '#282734',
  },
  {
    name: '年糕',
    trait: '虚张声势',
    voice: 1.19,
    tail: 1.14,
    build: 1.09,
    breed: '橘猫',
    color: 0x4dd3bf,
    ink: '#54dfcc',
    eyes: '#9dd3a7',
    base: '#fff1d1',
    fur: '#e69146',
  },
  {
    name: '皮蛋',
    trait: '闪电回手',
    voice: 0.88,
    tail: 0.63,
    build: 0.88,
    breed: '斯芬克斯无毛猫',
    color: 0xffbb3d,
    ink: '#ffbf46',
    eyes: '#9adac2',
    base: '#e7b8a0',
    fur: '#826b74',
  },
  {
    name: '泡芙',
    trait: '横着走路',
    voice: 1.08,
    tail: 0.94,
    build: 0.965,
    breed: '德文卷毛猫',
    color: 0x9570fa,
    ink: '#ac8aff',
    eyes: '#89c6ec',
    base: '#f0dec6',
    fur: '#704535',
  },
  {
    name: '墨宝',
    breed: '金眼黑猫',
    trait: '吵完舔爪',
    voice: 0.79,
    build: 1.115,
    tail: 1.23,
    color: 0x57aeff,
    ink: '#62c1ff',
    eyes: '#ffce26',
    base: '#211e21',
    fur: '#0e0d11',
  },
  {
    name: '花卷',
    breed: '长毛三花',
    trait: '先拍再说',
    voice: 1.265,
    build: 1.145,
    tail: 1.93,
    color: 0xf789b7,
    ink: '#ff98c5',
    eyes: '#b9b167',
    base: '#fff6e9',
    fur: '#d58b48',
  },
];

export const validSkin = (i) => Number.isInteger(i) && i >= 0 && i < coats.length;

// On a solo outing bring the two photo cats together. Never reuse a coat in
// the same game. Cameras and animations are keyed by coat, controls by seat.
export function lineup(skin, map, mode, seats = [], round = 0, rival = -1) {
  const first = validSkin(skin) ? skin : 0;
  const ids = [first];
  const add = (n) => {
    if (validSkin(n) && !ids.includes(n) && ids.length < 4) ids.push(n);
  };
  for (const n of seats) add(n);
  if (mode === 'duel' && seats.length < 2) add(rival);
  if (mode === 'battle' || mode === 'duel') {
    for (let i = 0; i < coats.length; i++)
      add((first + 1 + ((map + round + i) % (coats.length - 1))) % coats.length);
    return ids;
  }
  if (mode === 'free' && ids.length === 1) {
    add((first + 1 + (map % 3)) % 4);
    add(first === 5 ? 4 : 5);
    add(4);
  }
  if (first >= 4) add(first === 4 ? 5 : 4);
  for (let i = 1; i <= coats.length; i++) add((first + map + i) % coats.length);
  return ids;
}
