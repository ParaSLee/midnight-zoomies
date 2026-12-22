import { readFile } from 'node:fs/promises';
import data from '../src/assets/voices.js';

// MPEG-2 Layer III, mono, 24 kHz, 48 kbps, no bit reservoir. Keep three
// warm-up frames before the call for synthesis. Cutting the byte stream at
// these boundaries avoids a second lossy encode or another copy in git.
export function cutCalls(bank) {
  const bytes = 144,
    size = 576;
  if (!bank.length || bank.length % bytes) throw Error('Rebuild the constant-rate cat bank');
  for (let pos = 0; pos < bank.length; pos += bytes) {
    if (bank[pos] !== 255 || bank[pos + 1] !== 243 || bank[pos + 2] !== 100 || bank[pos + 4] !== 0)
      throw Error('Voice frames must be independently playable');
  }
  return data.map(([, , begin, duration]) => {
    const frame = Math.max(0, Math.floor(begin / size) - 3);
    const end = Math.ceil((begin + duration) / size) + 2;
    if (end * bytes > bank.length) throw Error('Incomplete clip');
    return { bytes: bank.subarray(frame * bytes, end * bytes), offset: (begin - frame * size) / 24000 };
  });
}

export const voiceChunks = {
  name: 'voice-chunks',
  setup(build) {
    let clips;
    build.onLoad({ filter: /voices\.mp3$/, namespace: 'file' }, async ({ path }) => {
      clips = cutCalls(await readFile(path));
      const refs = clips.map((_, i) => `import u${i} from "cat:${i}"`).join('\n');
      const list = clips.map(({ offset }, i) => `[u${i},${offset}]`).join(',');
      return { loader: 'js', contents: refs + '\nexport default [' + list + '];' };
    });
    build.onResolve({ filter: /^cat:\d+$/ }, ({ path }) => ({
      namespace: 'cat-take',
      path: path.slice(4) + '.mp3',
    }));
    build.onLoad({ filter: /.*/, namespace: 'cat-take' }, ({ path }) => ({
      loader: 'file',
      contents: clips[parseInt(path, 10)].bytes,
    }));
  },
};
