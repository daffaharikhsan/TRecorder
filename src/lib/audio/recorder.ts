// Perekam rapat: mikrofon (+ opsional audio tab/layar), dipecah otomatis per beberapa menit
// agar tiap potongan bisa langsung diproses & diunggah selama rapat berlangsung.

type RecorderOptions = {
  includeTab: boolean;
  pieceSec: number;
  onPiece: (piece: File) => void;
  onLevel?: (level: number) => void;
  onTick?: (elapsedSec: number) => void;
  /** Masalah yang perlu diketahui pengguna (mis. mikrofon terputus). */
  onWarning?: (message: string) => void;
};

function pickMime() {
  // iPhone/Safari hanya mendukung audio/mp4.
  const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/** Rekam audio tab hanya didukung browser desktop (bukan iPhone/Android). */
export const canCaptureTab = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

export class MeetingRecorder {
  private streams: MediaStream[] = [];
  private ctx?: AudioContext;
  private source?: MediaStream;
  private rec?: MediaRecorder;
  private mime = "";
  private piece = 0;
  private pending = 0; // MediaRecorder yang belum memicu onstop
  // Waktu dihitung dari jam, bukan jumlah tick: setInterval diperlambat browser saat tab di latar.
  private activeMs = 0;
  private resumedAt = 0;
  private pieceStartMs = 0;
  private timer?: ReturnType<typeof setInterval>;
  private raf = 0;
  private wake?: WakeLockSentinel;
  private stopRequested?: () => void;
  paused = false;
  tabAudio = false;

  constructor(private opts: RecorderOptions) {}

  private elapsedMs() {
    return this.activeMs + (this.paused ? 0 : performance.now() - this.resumedAt);
  }

  async start() {
    try {
      // Layar dulu: browser mewajibkan dipanggil dekat dengan klik pengguna.
      let disp: MediaStream | undefined;
      if (this.opts.includeTab && canCaptureTab()) {
        disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        this.streams.push(disp);
        disp.getVideoTracks().forEach((t) => t.stop());
      }
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.streams.push(mic);
      mic.getAudioTracks().forEach((t) => {
        t.onended = () => this.opts.onWarning?.("Mikrofon terputus — rekaman mungkin hening sejak titik ini.");
      });

      this.ctx = new AudioContext();
      await this.ctx.resume().catch(() => undefined);
      // iOS menangguhkan AudioContext saat ada telepon/Siri; lanjutkan begitu memungkinkan.
      this.ctx.onstatechange = () => {
        if (this.ctx && this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => undefined);
      };
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 512;
      this.ctx.createMediaStreamSource(mic).connect(analyser);

      if (disp?.getAudioTracks().length) {
        // Campur mikrofon + audio tab lewat AudioContext.
        const dest = this.ctx.createMediaStreamDestination();
        this.ctx.createMediaStreamSource(mic).connect(dest);
        const tab = this.ctx.createMediaStreamSource(disp);
        tab.connect(dest);
        tab.connect(analyser);
        this.source = dest.stream;
        this.tabAudio = true;
      } else {
        // Hanya mikrofon: rekam langsung tanpa AudioContext (lebih tahan interupsi di iOS).
        this.source = mic;
      }

      this.mime = pickMime();
      this.resumedAt = performance.now();
      this.startPiece();
      this.timer = setInterval(() => this.tick(), 1000);
      await this.requestWakeLock();
      document.addEventListener("visibilitychange", this.onVisible);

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

  private requestWakeLock = async () => {
    this.wake = await navigator.wakeLock?.request("screen").catch(() => undefined);
  };

  /** Wake lock & AudioContext dilepas browser saat halaman tersembunyi; ambil lagi saat kembali. */
  private onVisible = () => {
    if (document.visibilityState !== "visible") return;
    if (!this.wake || this.wake.released) void this.requestWakeLock();
    if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => undefined);
  };

  private startPiece() {
    const parts: Blob[] = [];
    const rec = new MediaRecorder(this.source!, { mimeType: this.mime || undefined, audioBitsPerSecond: 48_000 });
    const index = this.piece++;
    this.pending++;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onerror = () => this.opts.onWarning?.("Perekam mengalami gangguan — cek bagian rekaman setelah ini.");
    rec.onstop = () => {
      const type = rec.mimeType || this.mime || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      if (parts.length) this.opts.onPiece(new File(parts, `rekaman-${index + 1}.${ext}`, { type }));
      this.pending--;
      // Selesai hanya setelah SEMUA potongan (termasuk yang sedang berotasi) diserahkan.
      if (this.pending === 0) this.stopRequested?.();
    };
    rec.start(1000);
    this.rec = rec;
    this.pieceStartMs = this.elapsedMs();
  }

  private tick() {
    if (this.paused) return;
    const ms = this.elapsedMs();
    this.opts.onTick?.(Math.floor(ms / 1000));
    // Mulai potongan baru dulu, baru hentikan yang lama → tidak ada celah rekaman.
    if (ms - this.pieceStartMs >= this.opts.pieceSec * 1000) {
      const old = this.rec!;
      this.startPiece();
      old.stop();
    }
  }

  pause() {
    if (this.paused) return;
    this.rec?.pause();
    this.activeMs = this.elapsedMs();
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    this.rec?.resume();
    this.resumedAt = performance.now();
    this.paused = false;
  }

  /** Hentikan rekaman; selesai setelah semua potongan diserahkan ke onPiece. */
  stop() {
    return new Promise<void>((resolve) => {
      this.stopRequested = () => {
        this.release();
        resolve();
      };
      clearInterval(this.timer);
      if (this.rec && this.rec.state !== "inactive") this.rec.stop();
      else if (this.pending === 0) this.stopRequested();
    });
  }

  private release() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    if (this.ctx) this.ctx.onstatechange = null;
    this.ctx?.close().catch(() => undefined);
    this.wake?.release().catch(() => undefined);
    this.opts.onLevel?.(0);
  }
}
