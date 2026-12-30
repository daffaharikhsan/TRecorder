// Akses mikrofon & audio tab.
/** Rekam audio tab hanya didukung browser desktop (bukan iPhone/Android). */
export const canCaptureTab = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

export const captureTab = () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });

export const captureMic = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });

export const stopStream = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop());
