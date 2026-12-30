import "server-only";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { processMeeting } from "@/features/processing/workflow/process-meeting";
import { loggable } from "@/shared/lib/error-message";

/** Pastikan ada tepat satu workflow yang memproses rapat ini (aman dipanggil berulang). */
export async function ensureProcessing(meetingId: string) {
  try {
    await start(processMeeting, [meetingId], { hook: { token: `meeting:${meetingId}` } });
  } catch (e) {
    if (!HookConflictError.is(e)) throw e; // konflik = sudah ada yang berjalan
  }
}

/** Untuk server action: status sudah tersimpan, jadi gagal memulai tidak membatalkan aksi
 *  (halaman rapat memanggil ensureProcessing lagi). */
export async function tryStartProcessing(meetingId: string) {
  try {
    await ensureProcessing(meetingId);
  } catch (e) {
    console.error("[start-processing]", loggable(e));
  }
}
