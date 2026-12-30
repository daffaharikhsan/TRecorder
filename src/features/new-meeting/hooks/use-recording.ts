"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { createMeeting } from "@/features/meetings/actions/create-meeting";
import { finalizeUpload } from "@/features/meetings/actions/finalize-upload";
import type { MeetingInput } from "@/features/meetings/types";
import { MeetingRecorder } from "@/features/new-meeting/audio/recorder";
import type { Flow } from "@/features/new-meeting/hooks/use-flow";
import { usePieceUploads } from "@/features/new-meeting/hooks/use-piece-uploads";
import { stopAndFinalize, useStopOnLeave } from "@/features/new-meeting/hooks/use-stop-on-leave";
import { useTabAudio } from "@/features/new-meeting/hooks/use-tab-audio";
import { PIECE_SEC } from "@/features/new-meeting/lib/piece-sec";
import { errMsg } from "@/shared/lib/error-message";

export type Recording = ReturnType<typeof useRecording>;

/** Alur rekam: mikrofon → bagian per 10 menit diunggah sambil jalan → mulai proses di server. */
export function useRecording({ phase, setPhase, setProgress }: Flow, getInput: () => MeetingInput) {
  const router = useRouter();
  const recorder = useRef<MeetingRecorder | null>(null);
  const level = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const tab = useTabAudio();
  const { session, saved, failed, reset, setMeeting, enqueue, retryFailed } = usePieceUploads(setProgress);
  const left = useStopOnLeave(recorder, session);

  /** null = izin ditolak atau perekam gagal dinyalakan. */
  async function openRecorder() {
    const r = new MeetingRecorder({
      includeTab: tab.enabled,
      pieceSec: PIECE_SEC,
      onPiece: enqueue,
      onLevel: (v) => (level.current = v),
      onTick: setElapsed,
      onWarning: (msg) => toast.warning(msg),
    });
    try {
      await r.start();
      return r;
    } catch (e) {
      toast.error(`Tidak bisa mulai merekam: ${errMsg(e)}`);
      return null;
    }
  }

  async function openMeeting(r: MeetingRecorder) {
    try {
      setMeeting(await createMeeting({ ...getInput(), source: "record" }));
      return true;
    } catch (e) {
      await r.stop();
      toast.error(`Tidak bisa membuat rapat: ${errMsg(e)}`);
      return false;
    }
  }

  async function start() {
    if (phase !== "idle") return; // cegah ketuk ganda
    setPhase("starting");
    reset();
    setElapsed(0);
    // Mikrofon dulu, baru rapat dibuat → izin ditolak tidak meninggalkan rapat kosong.
    const r = await openRecorder();
    if (!r) return setPhase("idle");
    if (left.current) return r.stop(); // halaman ditinggalkan saat izin mikrofon diminta
    if (!(await openMeeting(r))) return setPhase("idle");
    if (left.current) return stopAndFinalize(r, session);
    if (tab.enabled && !r.tabAudio) toast.warning("Audio tab tidak ikut dibagikan — hanya mikrofon yang direkam.");
    recorder.current = r;
    setPaused(false);
    setPhase("recording");
  }

  async function finish() {
    setPhase("finishing");
    const { meetingId } = session.current;
    try {
      await finalizeUpload(meetingId, undefined, getInput());
      setPhase("idle"); // lepas peringatan "tinggalkan halaman" sebelum pindah
      router.push(`/m/${meetingId}`);
    } catch (e) {
      toast.error(errMsg(e));
      setPhase("review");
    }
  }

  /** Unggah ulang yang gagal lalu selesaikan; bila masih ada yang gagal, minta keputusan pengguna. */
  async function retryAndFinish(failMessage: string) {
    if (await retryFailed()) return finish();
    toast.error(failMessage);
    setPhase("review");
  }

  async function stop() {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    setPhase("finishing");
    setProgress({ label: "Menyimpan bagian terakhir", ratio: 0.5 });
    await r.stop();
    await session.current.queue;
    await retryAndFinish("Ada bagian rekaman yang belum terunggah. Coba lagi atau unduh sebagai cadangan.");
  }

  async function retry() {
    setPhase("finishing");
    await retryAndFinish("Masih gagal. Cek koneksi lalu coba lagi.");
  }

  function togglePause() {
    const r = recorder.current;
    if (!r) return;
    if (r.paused) r.resume();
    else r.pause();
    setPaused(r.paused);
  }

  return { level, elapsed, paused, saved, failed, tab, start, stop, retry, finish, togglePause };
}
