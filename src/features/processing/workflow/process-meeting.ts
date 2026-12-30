import { sleep } from "workflow";
import { runStep } from "@/features/processing/pipeline/run-step";
import type { StepResult } from "@/features/processing/pipeline/step-result";
import { errMsg } from "@/shared/lib/error-message";

/**
 * Menggerakkan pipeline satu rapat sampai selesai, sepenuhnya di server (tab boleh ditutup).
 * Tiap step mengerjakan satu unit kerja; saat kuota Groq habis, workflow tidur tanpa memakai
 * fungsi. Seluruh progres ada di database, jadi workflow baru bisa meneruskan yang lama.
 */
export async function processMeeting(meetingId: string) {
  "use workflow";
  let failures = 0;
  while (true) {
    let r: StepResult;
    try {
      r = await runUnit(meetingId);
      failures = 0;
    } catch (e) {
      // Gangguan database/jaringan yang tidak pulih oleh percobaan ulang bawaan step.
      if (++failures >= 10) throw e;
      await sleep("2m");
      continue;
    }
    if (r.state === "done" || r.state === "error" || r.state === "uploading") return r.state;
    if (r.state === "wait") await sleep(`${Math.max(1, Math.ceil(r.waitSec))}s`);
    // Gangguan sementara (mis. Groq 5xx): beri jeda agar 3 percobaan tidak habis seketika.
    else if (r.state === "working" && r.warning) await sleep("15s");
    // Klaim dipegang percobaan yang mati di tengah jalan; tak ada yang bisa memberi kabar,
    // jadi dicek berkala sampai klaim itu basi (6 menit).
    else if (r.state === "busy") await sleep("30s");
  }
}

async function runUnit(meetingId: string) {
  "use step";
  try {
    return await runStep(meetingId);
  } catch (e) {
    throw new Error(errMsg(e)); // galat asli bisa memuat isi rapat, padahal dicatat Workflow
  }
}
