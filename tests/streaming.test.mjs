import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { bytes } from '../src/rig.js';
import { packMesh } from '../tools/assets/mesh-delta.mjs';

test('The browser reconstructs the character rigs, skin weights, world, and all LOD index buffers byte for byte', async () => {
  for (const name of ['cat', 'detail', 'owner', 'furniture', 'objects', 'distance']) {
    const source = await readFile(new URL('../src/assets/' + name + '.bin', import.meta.url));
    const raw = inflateRawSync(source);
    const packed = packMesh(raw, name);
    assert.ok(raw.equals(bytes(source.toString('base64'))), name + ' developer file');
    assert.ok(raw.equals(bytes(packed)), name + ' release file');
    assert.ok(JSON.stringify(packed).length < source.toString('base64').length, name + ' transfer size');
  }
});
