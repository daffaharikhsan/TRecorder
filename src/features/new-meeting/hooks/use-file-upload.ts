"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createMeeting } from "@/features/meetings/actions/create-meeting";
import { finalizeUpload } from "@/features/meetings/actions/finalize-upload";
import type { MeetingInput } from "@/features/meetings/types";
import { processAudio, type AudioChunk } from "@/features/new-meeting/audio/process-audio";
import { uploadChunk } from "@/features/new-meeting/audio/upload-chunk";
import type { Flow } from "@/features/new-meeting/hooks/use-flow";
import { errMsg } from "@/shared/lib/error-message";
import { fmtMB } from "@/shared/lib/format-size";

/** Alur unggah: konversi di browser → unggah per potongan → mulai proses di server. */
export function useFileUpload({ phase, setPhase, setProgress }: Flow, getInput: () => MeetingInput) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);

  async function uploadAll(meetingId: string, chunks: AudioChunk[]) {
    const n = chunks.length;
    for (const [i, chunk] of chunks.entries()) {
      const onProgress = (r: number) => setProgress({ label: `Unggah ${i + 1}/${n}`, ratio: (i + r) / n });
      await uploadChunk({ meetingId, idx: i, chunk, offsetSec: 0, onProgress });
    }
  }

  async function convertAndUpload(source: File) {
    const onProgress = (ratio: number) => setProgress({ label: "Konversi audio", ratio });
    onProgress(0);
    const { chunks, outBytes } = await processAudio(source, onProgress);
    const id = await createMeeting({ ...getInput(), source: "upload", sourceName: source.name });
    await uploadAll(id, chunks);
    await finalizeUpload(id, `${fmtMB(source.size)} → ${fmtMB(outBytes)} · ${chunks.length} potongan`);
    return id;
  }

  async function start() {
    if (!file || phase !== "idle") return;
    setPhase("processing");
    try {
      router.push(`/m/${await convertAndUpload(file)}`);
    } catch (e) {
      toast.error(`Gagal memproses: ${errMsg(e)}`);
      setPhase("idle");
      setProgress(null);
    }
  }

  return { file, setFile, start };
}
