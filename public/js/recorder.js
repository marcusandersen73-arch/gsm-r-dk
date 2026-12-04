// Optager ét opkald: blander min mikrofon og den andens stemme til én lydfil.
// Streams kan komme til undervejs (direkte WebRTC eller reserve via mødested).
export class CallRecorder {
  constructor() {
    this.ac = new AudioContext();
    this.ac.resume().catch(() => {});
    this.dst = this.ac.createMediaStreamDestination();
    this.seen = new Set();
    this.chunks = [];
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    this.mime = types.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) ?? '';
    this.ext = this.mime.startsWith('audio/mp4') ? 'm4a' : 'webm';
    this.mr = new MediaRecorder(this.dst.stream, this.mime ? { mimeType: this.mime } : undefined);
    this.mr.ondataavailable = (e) => { if (e.data?.size) this.chunks.push(e.data); };
    this.mr.start(1000);
    this.started = Date.now();
  }

  addStream(stream) {
    if (!stream || this.seen.has(stream.id) || !stream.getAudioTracks().length) return;
    this.seen.add(stream.id);
    try { this.ac.createMediaStreamSource(stream).connect(this.dst); } catch {}
  }

  // Returns a Blob (or null if it was practically empty).
  finish() {
    return new Promise((resolve) => {
      const done = () => {
        this.ac.close().catch(() => {});
        const blob = new Blob(this.chunks, { type: this.mime || 'audio/webm' });
        resolve(blob.size > 2000 ? blob : null);
      };
      if (this.mr.state === 'inactive') return done();
      this.mr.onstop = done;
      try { this.mr.stop(); } catch { done(); }
    });
  }
}

// Blander lyd fra flere streams til én udgående stream (bruges til at lade en supervisor lytte med).
export class Tap {
  constructor() {
    this.ac = new AudioContext();
    this.ac.resume().catch(() => {});
    this.dst = this.ac.createMediaStreamDestination();
    this.seen = new Set();
  }
  add(stream) {
    if (!stream || this.seen.has(stream.id) || !stream.getAudioTracks().length) return;
    this.seen.add(stream.id);
    try { this.ac.createMediaStreamSource(stream).connect(this.dst); } catch {}
  }
  get stream() { return this.dst.stream; }
  close() { this.ac.close().catch(() => {}); }
}
