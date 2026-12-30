// Format berkas rekaman dari MediaRecorder.
export function pickMime() {
  // iPhone/Safari hanya mendukung audio/mp4.
  const types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function extensionOf(type: string) {
  if (type.includes("mp4")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  return "webm";
}

/** Gabungkan data satu bagian rekaman (nomor mulai 1) menjadi berkas. */
export const recordingFile = (parts: Blob[], no: number, type: string) => new File(parts, `rekaman-${no}.${extensionOf(type)}`, { type });
