// Perekam rapat: mikrofon (+ opsional audio tab/layar), dipecah otomatis per beberapa menit
// agar tiap potongan bisa langsung diproses & diunggah selama rapat berlangsung.
import { canCaptureTab, captureMic, captureTab, stopStream } from "@/features/new-meeting/audio/capture";
import { startLevelMeter } from "@/features/new-meeting/audio/level-meter";
import { pickMime, recordingFile } from "@/features/new-meeting/audio/recording-file";
import { ScreenWakeLock } from "@/features/new-meeting/audio/screen-wake-lock";

type RecorderOptions = {
  includeTab: boolean;
  pieceSec: number;
  onPiece: (piece: File) => void;
  onLevel?: (level: number) => void;
  onTick?: (elapsedSec: number) => void;
  /** Masalah yang perlu diketahui pengguna (mis. mikrofon terputus). */
  onWarning?: (message: string) => void;
};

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
  private stopMeter?: () => void;
  private wake = new ScreenWakeLock();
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
      const tab = await this.openTab();
      const mic = await this.openMic();
      const ctx = await this.openAudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(mic).connect(analyser);
      // Hanya mikrofon: rekam langsung tanpa AudioContext (lebih tahan interupsi di iOS).
      this.source = tab?.getAudioTracks().length ? this.mixTab(ctx, mic, tab, analyser) : mic;

      this.mime = pickMime();
      this.resumedAt = performance.now();
      this.startPiece();
      this.timer = setInterval(() => this.tick(), 1000);
      await this.wake.acquire();
      document.addEventListener("visibilitychange", this.onVisible);
      this.stopMeter = startLevelMeter(analyser, (level) => this.opts.onLevel?.(this.paused ? 0 : level));
    } catch (e) {
      this.release();
      throw e;
    }
  }

  private async openTab() {
    if (!this.opts.includeTab || !canCaptureTab()) return undefined;
    const tab = await captureTab();
    this.streams.push(tab);
    tab.getVideoTracks().forEach((t) => t.stop());
    return tab;
  }

  private async openMic() {
    const mic = await captureMic();
    this.streams.push(mic);
    mic.getAudioTracks().forEach((t) => {
      t.onended = () => this.opts.onWarning?.("Mikrofon terputus — rekaman mungkin hening sejak titik ini.");
    });
    return mic;
  }

  private async openAudioContext() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    await ctx.resume().catch(() => undefined);
    // iOS menangguhkan AudioContext saat ada telepon/Siri; lanjutkan begitu memungkinkan.
    ctx.onstatechange = () => {
      if (ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(() => undefined);
    };
    return ctx;
  }

  /** Campur mikrofon + audio tab lewat AudioContext. */
  private mixTab(ctx: AudioContext, mic: MediaStream, tab: MediaStream, analyser: AnalyserNode) {
    const dest = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(mic).connect(dest);
    const tabSource = ctx.createMediaStreamSource(tab);
    tabSource.connect(dest);
    tabSource.connect(analyser);
    this.tabAudio = true;
    return dest.stream;
  }

  /** Wake lock & AudioContext dilepas browser saat halaman tersembunyi; ambil lagi saat kembali. */
  private onVisible = () => {
    if (document.visibilityState !== "visible") return;
    void this.wake.acquire();
    if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => undefined);
  };

  private startPiece() {
    const parts: Blob[] = [];
    const rec = new MediaRecorder(this.source!, { mimeType: this.mime || undefined, audioBitsPerSecond: 48_000 });
    const index = this.piece++;
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onerror = () => this.opts.onWarning?.("Perekam mengalami gangguan — cek bagian rekaman setelah ini.");
    rec.onstop = () => {
      const type = rec.mimeType || this.mime || "audio/webm";
      if (parts.length) this.opts.onPiece(recordingFile(parts, index + 1, type));
      this.pending--;
      // Selesai hanya setelah SEMUA potongan (termasuk yang sedang berotasi) diserahkan.
      if (this.pending === 0) this.stopRequested?.();
    };
    rec.start(1000);
    this.pending++; // setelah start(): bila gagal menyala, onstop tidak akan pernah datang
    this.rec = rec;
    this.pieceStartMs = this.elapsedMs();
  }

  private tick() {
    if (this.paused) return;
    const ms = this.elapsedMs();
    this.opts.onTick?.(Math.floor(ms / 1000));
    // Mulai potongan baru dulu, baru hentikan yang lama → tidak ada celah rekaman.
    if (ms - this.pieceStartMs < this.opts.pieceSec * 1000) return;
    const old = this.rec!;
    if (old.state === "inactive") return; // mikrofon terputus: tidak ada lagi yang bisa direkam
    this.startPiece();
    old.stop();
  }

  pause() {
    if (this.paused) return;
    if (this.rec?.state === "recording") this.rec.pause();
    this.activeMs = this.elapsedMs();
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    if (this.rec?.state === "paused") this.rec.resume();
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
    this.stopMeter?.();
    document.removeEventListener("visibilitychange", this.onVisible);
    this.streams.forEach(stopStream);
    if (this.ctx) this.ctx.onstatechange = null;
    this.ctx?.close().catch(() => undefined);
    this.wake.release();
    this.opts.onLevel?.(0);
  }
}
