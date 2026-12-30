/** Laporkan volume puncak (0–1) tiap frame; mengembalikan fungsi penghenti. */
export function startLevelMeter(analyser: AnalyserNode, onLevel: (level: number) => void) {
  const buf = new Uint8Array(analyser.fftSize);
  let raf = 0;
  const loop = () => {
    analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
    onLevel(Math.min(1, (peak / 128) * 1.6));
    raf = requestAnimationFrame(loop);
  };
  loop();
  return () => cancelAnimationFrame(raf);
}
