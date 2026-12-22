export const places = [
  { name: '午夜公寓', location: '上海', time: '00:17', label: '雨夜霓虹', key: 'midnight' },
  { name: '日式住宅', location: '京都', time: '16:48', label: '和室夕照', key: 'japan' },
  { name: '美式住宅', location: '波特兰', time: '08:26', label: '林间晨光', key: 'america' },
  { name: '放学以后', location: '学校', time: '17:36', label: '黄昏校园', key: 'school' },
];

// Keep the existing apartment record keys when reading older saves.
export const recordKey = (s) => (s.map ? places[s.map].key + '.' : '') + 'record' + s.level + '_' + s.laps;

export const arenaList = [
  { name: '霓虹追光', x: -0.78, z: -7.89, radius: 1.88, rule: '踩中红点，怒气 +38' },
  { name: '花见争席', x: -0.4, z: -9.1, radius: 2.12, rule: '独占花圈，持续回血' },
  { name: '扫地机暴走', x: 10.5, z: -0.4, radius: 2.27, rule: '跳上扫地机，蓄力反击' },
  { name: '下课躲避球', x: -2.2, z: -15.7, radius: 2.27, rule: '挥爪反弹球，命中算你的' },
];
