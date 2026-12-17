// Render a QR with square, integer pixels. Keep the invitation usable
// via copy even if an unusually long SDP cannot fit into a single QR.
export async function drawQR(canvas, text) {
  const { default: QR } = await import('qrcode');
  if (!canvas.isConnected) return;
  try {
    const data = QR.create(text, { errorCorrectionLevel: text.length > 430 ? 'L' : 'M' }).modules;
    const size = data.size,
      scale = Math.max(4, Math.ceil(584 / (size + 8)));
    canvas.width = canvas.height = (size + 8) * scale;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080911';
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (data.get(y, x)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
  } catch {
    canvas.parentElement.hidden = true;
  }
}

export async function copyField(field) {
  if (!field?.value) return false;
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    try {
      return !!document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

// Start only on an explicit request. One camera, never a microphone.
// A pending permission prompt can resolve after the panel was dismissed.
export class Scanner {
  async open(video, onCode, onError) {
    if (!navigator.mediaDevices?.getUserMedia) return onError('当前浏览器无法扫码，请直接粘贴文字');
    const token = (this.token = {});
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      if (this.token !== token || !video.isConnected) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.video = video;
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      const { default: decode } = await import('jsqr');
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const read = () => {
        if (this.token !== token) return;
        if (document.hidden || !video.isConnected) return this.close();
        if (video.readyState >= 2 && video.videoWidth) {
          const size = Math.min(video.videoWidth, video.videoHeight);
          const n = Math.min(868, size);
          if (c.width !== n) c.width = c.height = n;
          ctx.drawImage(
            video,
            (video.videoWidth - size) / 2,
            (video.videoHeight - size) / 2,
            size,
            size,
            0,
            0,
            n,
            n
          );
          const hit = decode(ctx.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' });
          if (hit?.data) {
            this.close();
            return onCode(hit.data);
          }
        }
        this.timer = setTimeout(read, 171);
      };
      read();
    } catch {
      if (this.token === token) {
        this.close();
        onError('没有打开相机。你也可以粘贴联机码。');
      }
    }
  }
  close() {
    this.token = null;
    clearTimeout(this.timer);
    if (this.video) {
      this.video.srcObject?.getTracks().forEach((t) => t.stop());
      this.video.srcObject = null;
      this.video = null;
    }
  }
}
