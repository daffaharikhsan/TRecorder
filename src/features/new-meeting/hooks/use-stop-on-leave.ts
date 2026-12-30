"use client";

import { useEffect, useRef, type RefObject } from "react";
import { finalizeUpload } from "@/features/meetings/actions/finalize-upload";
import type { MeetingRecorder } from "@/features/new-meeting/audio/recorder";
import type { RecordingSession } from "@/features/new-meeting/hooks/use-piece-uploads";

export async function stopAndFinalize(recorder: MeetingRecorder, session: RefObject<RecordingSession>) {
  await recorder.stop();
  await session.current.queue;
  const { meetingId } = session.current;
  if (meetingId) await finalizeUpload(meetingId).catch(() => undefined);
}

/**
 * Pindah halaman saat merekam: hentikan perekam & proses bagian yang sudah tersimpan
 * (tanpa ini mikrofon tetap menyala dan rapat macet di status "uploading").
 * Mengembalikan penanda "halaman sudah ditinggalkan" untuk perekam yang masih disiapkan.
 */
export function useStopOnLeave(recorder: RefObject<MeetingRecorder | null>, session: RefObject<RecordingSession>) {
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      const active = recorder.current;
      if (!active) return;
      recorder.current = null;
      void stopAndFinalize(active, session);
    };
  }, [recorder, session]);
  return left;
}
