// Observe real Web Audio start/stop boundaries, not UI text or a mock audio API.
export async function listen(page) {
  await page.addInitScript(instrumentAudio);
  if (page.url() !== 'about:blank') await page.evaluate(instrumentAudio);
}
function instrumentAudio() {
  if (window.heard) return;
  window.heard = [];
  const original = AudioBufferSourceNode.prototype;
  const start = original.start,
    stop = original.stop;
  const calls = new WeakMap();
  original.start = function (time = 0, offset = 0, len, ...rest) {
    const bank = this.buffer?.duration > 120;
    const slice =
      this.buffer?.sampleRate === 24000 &&
      this.buffer.duration >= len &&
      this.buffer.duration < len + 0.7 &&
      offset > 0;
    if ((bank || slice) && len > 0 && len < 8) {
      const call = {
        time: time || this.context.currentTime,
        offset,
        len,
        rate: this.playbackRate.value,
        stops: [],
      };
      calls.set(this, call);
      window.recording = this.buffer;
      window.heard.push(call);
      this.addEventListener('ended', () => (call.end = this.context.currentTime));
    }
    return start.apply(this, arguments);
  };
  original.stop = function (time) {
    calls.get(this)?.stops.push(time ?? this.context.currentTime);
    return stop.apply(this, arguments);
  };
}
export async function resetSound(page) {
  await page.evaluate(() => {
    window.heard.length = 0;
  });
}
export async function heard(page) {
  await page.waitForFunction(() => window.heard.length > 0);
  return page.evaluate(() => window.heard);
}
