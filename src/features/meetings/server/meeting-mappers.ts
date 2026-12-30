import "server-only";
import type { ExportData } from "@/features/exports/types";
import type { MeetingDetail } from "@/features/meetings/server/get-meeting-detail";
import type { MeetingViewData } from "@/features/meetings/types";

/** Data rapat untuk berkas unduhan. */
export function toExportData(d: MeetingDetail): ExportData {
  return {
    title: d.meeting.title,
    createdAt: d.meeting.createdAt.toISOString(),
    durationSec: d.meeting.durationSec,
    segments: d.segments,
    participants: d.participants,
    minutes: d.minutes,
    tidy: d.tidy,
    translation: d.translation,
  };
}

/** Data rapat untuk halaman (harus bisa diserialkan ke komponen klien). */
export function toViewData(d: MeetingDetail): MeetingViewData {
  const { meeting: m } = d;
  return {
    id: m.id,
    title: m.title,
    status: m.status,
    error: m.error,
    createdAt: m.createdAt.toISOString(),
    durationSec: m.durationSec,
    whisperModel: m.whisperModel,
    rawText: m.rawText,
    context: m.context,
    glossary: m.glossary,
    options: m.options,
    chunks: d.chunks.map((c) => ({ idx: c.idx, status: c.status, rawText: c.rawText, error: c.error })),
    steps: d.steps.map((s) => ({ step: s.step, status: s.status, detail: s.detail, state: s.state ?? null })),
    segments: d.segments,
    participants: d.participants,
    minutes: d.minutes,
    tidy: d.tidy,
    translation: d.translation,
  };
}
