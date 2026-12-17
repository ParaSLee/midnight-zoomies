// A drum and bass pattern for each floor. Use the same short-lived Web Audio
// voices as the rest of the score, without starting more sample loops.
const sets = [
  // Roots (MIDI), eight bars per phrase. Dots indicate rests in the drums.
  {
    tempo: 128,
    roots: [40, 40, 36, 38, 40, 43, 36, 38],
    kicks: 'x...x...x...x...',
    bass: '..0...7...0..a..',
    notes: [12, 19, 24, 22, 19, 15],
  },
  {
    tempo: 115,
    roots: [38, 38, 34, 33, 38, 36, 34, 33],
    kicks: 'x.....x.x..x....',
    bass: '0.....0...7..c..',
    notes: [24, 22, 17, 19, 12, 19],
  },
  {
    tempo: 134,
    roots: [42, 45, 40, 38, 42, 45, 40, 37],
    kicks: 'x..x....x.x.....',
    bass: '0..3..5.0.7..a..',
    notes: [19, 22, 12, 15, 14, 17],
  },
  {
    tempo: 146,
    roots: [36, 36, 39, 34, 36, 41, 43, 34],
    kicks: 'x....x..x.x...x.',
    bass: '0.7...c.0....7..',
    notes: [24, 15, 22, 19, 27, 19],
  },
];
export function scoreStep(sound, game, delay) {
  const kit = sets[game.map],
    beat = sound.beat,
    b = beat % 16,
    bar = Math.floor(beat / 16) % 8;
  const root = kit.roots[bar],
    out = sound.music;
  // Leave the player's words in front. Build a faster top line when the
  // next knockout could decide the match, then cut the pattern on victory.
  const point = game.field.goal > 1 && game.cats.some((c) => c.kos === game.field.goal - 1);
  const rush = point || game.field.limit - game.elapsed < 10;
  const tick = 15 / (kit.tempo + (rush ? 7 : 0));
  if (game.field.ending) return tick;
  const accent = game.player.speak > 0 ? 0.47 : 1;
  const pitch = (n) => 440 * 2 ** ((root + n - 69) / 12);
  if (kit.kicks[b] === 'x') {
    sound.tone(163, 0.293, 0.33, 'sine', delay, 40, out);
    sound.noise(1386, 0.056, 0.125, 1.1, delay, 390, out);
  }
  if (b === 4 || b === 12) {
    sound.noise(3156, 0.185, 0.243, 0.69, delay, 1147, out);
    sound.tone(321, 0.127, 0.151, 'triangle', delay, 125, out);
  }
  if (b % 2 === 0 || (rush && b > 9))
    sound.noise(
      7174,
      b % 4 === 2 ? 0.127 : 0.076,
      accent * (b % 4 === 2 ? 0.09 : 0.046),
      1.32,
      delay,
      4621,
      out
    );
  const step = kit.bass[b];
  if (step !== '.') {
    const f = pitch(parseInt(step, 16));
    sound.tone(f, 0.37, 0.242, 'triangle', delay, f * 0.987, out);
    sound.tone(f / 2, 0.363, 0.143, 'sine', delay, f * 0.49, out);
  }
  const n = [1, 4, 6, 9, 11, 14].indexOf(b);
  if (n >= 0 && (n % 2 === bar % 2 || rush)) {
    const f = pitch(kit.notes[(n + bar) % 6]);
    const pluck = game.map === 1;
    sound.tone(f, pluck ? 0.492 : 0.254, 0.104 * accent, pluck ? 'sine' : 'triangle', delay, f * 0.999, out);
    sound.tone(f * (pluck ? 2.016 : 1.503), 0.132, 0.046 * accent, 'sine', delay, f * 1.995, out);
    if (pluck) sound.tone(f, 0.27, 0.029 * accent, 'triangle', delay + tick * 1.5, f, out);
  }
  return tick;
}
