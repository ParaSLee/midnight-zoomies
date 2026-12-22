// Integers in one vertex lane change little from the previous vertex.
// Negative strides identify byte lanes (normals), positive ones are 16-bit.
// Reconstruct the source buffer before the existing mesh loader sees it.
export function restoreMesh(input, fields) {
  if (!fields) return input;
  const output = new Uint8Array(input);
  for (const [offset, count, stride] of fields) {
    const step = Math.abs(stride);
    const wide = stride > 0;
    const lane = wide
      ? new Uint16Array(output.buffer, offset, count)
      : output.subarray(offset, offset + count);
    for (let i = 0; i < count; i++) {
      const code = input[offset + i] | (wide ? input[offset + count + i] << 8 : 0);
      const delta = (code >>> 1) ^ -(code & 1);
      lane[i] = (i < step ? 0 : lane[i - step]) + delta;
    }
  }
  return output;
}
