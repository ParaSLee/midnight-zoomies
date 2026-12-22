// The offline HTML carries a base64 bank. The site caches its hashed
// sound files independently and never blocks a frame on the decoder.
export async function audioBytes(encoded, priority = 'low') {
  if (encoded.endsWith('.mp3')) {
    const response = await fetch(encoded, { priority });
    if (!response.ok) throw Error('Audio could not load');
    return new Uint8Array(await response.arrayBuffer());
  }
  const raw = atob(encoded);
  const data = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
  return data;
}
