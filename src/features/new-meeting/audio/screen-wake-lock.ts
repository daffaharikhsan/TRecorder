/** Jaga layar tetap menyala; browser melepasnya saat halaman tersembunyi, jadi perlu diambil lagi. */
export class ScreenWakeLock {
  private lock?: WakeLockSentinel;

  async acquire() {
    if (this.lock && !this.lock.released) return;
    this.lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
  }

  release() {
    this.lock?.release().catch(() => undefined);
  }
}
