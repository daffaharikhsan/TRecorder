// Perekam rapat: mikrofon (+ opsional audio tab/layar), dipecah otomatis per beberapa menit
// agar tiap potongan bisa langsung diproses & diunggah selama rapat berlangsung.

export type RecorderOptions = {
  includeTab: boolean;
  pieceSec: number;
  onPiece: (piece: File, index: number) => void;
  onLevel?: (level: number) => void;
  onTick?: (elapsedSec: number) => void;
};

function pickMime() {
  const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export class MeetingRecorder {
  private streams: MediaStream[] = [];
  private ctx?: AudioContext;
  private dest?: MediaStreamAudioDestinationNode;
  private rec?: MediaRecorder;
  private mime = "";
  private piece = 0;
  private pieceElapsed = 0;
  private elapsed = 0;
  private timer?: ReturnType<typeof setInterval>;
  private raf = 0;
  private wake?: WakeLockSentinel;
  private stopped?: () => void;
  paused = false;
  tabAudio = false;

  constructor(private opts: RecorderOptions) {}

  async start() {
    try {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.streams.push(mic);
      this.ctx = new AudioContext();
      this.dest = this.ctx.createMediaStreamDestination();
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 512;
      const add = (s: MediaStream) => {
        const src = this.ctx!.createMediaStreamSource(s);
        src.connect(this.dest!);
        src.connect(analyser);
      };
      add(mic);

      if (this.opts.includeTab) {
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        this.streams.push(disp);
        disp.getVideoTracks().forEach((t) => t.stop());
        if (disp.getAudioTracks().length) {
          add(disp);
          this.tabAudio = true;
        }
      }

      this.mime = pickMime();
      this.startPiece();
      this.timer = setInterval(() => this.tick(), 1000);
      this.wake = await navigator.wakeLock?.request("screen").catch(() => undefined);

      const buf = new Uint8Array(analyser.fftSize);
      const loop = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        this.opts.onLevel?.(this.paused ? 0 : Math.min(1, (peak / 128) * 1.6));
        this.raf = requestAnimationFrame(loop);
      };
      loop();
    } catch (e) {
      this.release();
      throw e;
    }
  }

  private startPiece() {
    const parts: Blob[] = [];
    const rec = new MediaRecorder(this.dest!.stream, { mimeType: this.mime || undefined, audioBitsPerSecond: 48_000 });
    const index = this.piece++;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      const type = rec.mimeType || this.mime || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      if (parts.length) this.opts.onPiece(new File(parts, `rekaman-${index}.${ext}`, { type }), index);
      if (this.rec === rec && this.stopped) this.stopped();
    };
    rec.start(1000);
    this.rec = rec;
    this.pieceElapsed = 0;
  }

  private tick() {
    if (this.paused) return;
    this.elapsed++;
    this.pieceElapsed++;
    this.opts.onTick?.(this.elapsed);
    // Mulai potongan baru dulu, baru hentikan yang lama → tidak ada celah rekaman.
    if (this.pieceElapsed >= this.opts.pieceSec) {
      const old = this.rec!;
      this.startPiece();
      old.stop();
    }
  }

  pause() {
    this.rec?.pause();
    this.paused = true;
  }

  resume() {
    this.rec?.resume();
    this.paused = false;
  }

  /** Hentikan rekaman; selesai setelah potongan terakhir diserahkan ke onPiece. */
  stop() {
    return new Promise<void>((resolve) => {
      this.stopped = () => {
        this.release();
        resolve();
      };
      clearInterval(this.timer);
      if (this.rec && this.rec.state !== "inactive") this.rec.stop();
      else this.stopped();
    });
  }

  private release() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    this.ctx?.close().catch(() => undefined);
    this.wake?.release().catch(() => undefined);
    this.opts.onLevel?.(0);
  }
}
