"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { processAudio } from "@/features/new-meeting/audio/process-audio";
import { uploadChunk } from "@/features/new-meeting/audio/upload-chunk";
import type { Flow } from "@/features/new-meeting/hooks/use-flow";
import { PIECE_SEC } from "@/features/new-meeting/lib/piece-sec";
import { errMsg } from "@/shared/lib/error-message";

/** Satu bagian rekaman: posisinya di rapat dan nomor potongan yang dipesan (`slots` buah mulai `idx`). */
type Piece = { file: File; offset: number; idx: number; slots: number };
export type FailedPiece = Piece;
/** Rekaman yang sedang berjalan: rapat, nomor & posisi potongan berikutnya, dan antrean unggah. */
export type RecordingSession = { meetingId: string; idx: number; offset: number; queue: Promise<void> };

const newSession = (): RecordingSession => ({ meetingId: "", idx: 0, offset: 0, queue: Promise.resolve() });

/**
 * Pesan nomor potongan sekali saja: unggah ulang memakai nomor yang sama, sehingga urutannya
 * tetap sesuai waktu dan potongan yang ternyata sudah tercatat tidak menjadi ganda.
 */
function reserve(s: RecordingSession, piece: Piece, count: number) {
  if (count <= piece.slots) return;
  piece.idx = s.idx;
  piece.slots = count;
  s.idx += count;
}

/** Unggah bagian-bagian rekaman secara berurutan; yang gagal disimpan untuk dicoba lagi. */
export function usePieceUploads(setProgress: Flow["setProgress"]) {
  const session = useRef<RecordingSession>(newSession());
  const [saved, setSaved] = useState(0);
  // Bagian yang gagal terunggah: disimpan di ref (untuk logika) + state (untuk tampilan).
  const failedRef = useRef<FailedPiece[]>([]);
  const [failed, setFailedState] = useState<FailedPiece[]>([]);
  const setFailed = (f: FailedPiece[]) => {
    failedRef.current = f;
    setFailedState(f);
  };

  function reset() {
    session.current = newSession();
    setSaved(0);
    setFailed([]);
  }

  const setMeeting = (meetingId: string) => {
    session.current.meetingId = meetingId;
  };

  async function uploadPiece(piece: Piece) {
    const s = session.current;
    const { chunks, durationSec } = await processAudio(piece.file);
    reserve(s, piece, chunks.length);
    for (const [i, chunk] of chunks.entries()) {
      await uploadChunk({ meetingId: s.meetingId, idx: piece.idx + i, chunk, offsetSec: piece.offset });
    }
    setSaved((n) => n + 1);
    return durationSec;
  }

  async function handlePiece(file: File) {
    const s = session.current;
    if (!s.meetingId) return; // rapat gagal dibuat: tidak ada tujuan unggahan
    const piece: Piece = { file, offset: s.offset, idx: s.idx, slots: 0 };
    try {
      s.offset += await uploadPiece(piece);
    } catch (e) {
      reserve(s, piece, 1);
      s.offset += PIECE_SEC; // perkiraan agar timestamp potongan berikutnya tetap masuk akal
      setFailed([...failedRef.current, piece]);
      toast.error(`Satu bagian rekaman gagal diunggah: ${errMsg(e)}. Akan dicoba lagi saat rekaman selesai.`);
    }
  }

  function enqueue(piece: File) {
    const s = session.current;
    s.queue = s.queue.then(() => handlePiece(piece));
  }

  /** Coba unggah ulang bagian yang gagal; true bila semuanya berhasil. */
  async function retryFailed() {
    const pieces = failedRef.current;
    const remaining: FailedPiece[] = [];
    for (const [i, f] of pieces.entries()) {
      setProgress({ label: `Mengunggah ulang bagian gagal ${i + 1}/${pieces.length}`, ratio: i / pieces.length });
      try {
        await uploadPiece(f);
      } catch {
        remaining.push(f);
      }
    }
    setFailed(remaining);
    return !remaining.length;
  }

  return { session, saved, failed, reset, setMeeting, enqueue, retryFailed };
}
