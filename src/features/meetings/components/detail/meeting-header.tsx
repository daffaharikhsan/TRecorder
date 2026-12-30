"use client";

import { Sparkles, Trash2 } from "lucide-react";
import { deleteMeeting } from "@/features/meetings/actions/delete-meeting";
import { renameMeeting } from "@/features/meetings/actions/rename-meeting";
import { DownloadMenu } from "@/features/meetings/components/detail/download-menu";
import { EditableTitle } from "@/features/meetings/components/detail/editable-title";
import type { useMeetingAction } from "@/features/meetings/hooks/use-meeting-action";
import type { MeetingViewData } from "@/features/meetings/types";
import { fmtDateTime } from "@/shared/lib/format-date";
import { fmtTime } from "@/shared/lib/format-time";
import { GhostButton } from "@/shared/ui/ghost-button";
import { Label } from "@/shared/ui/label";

type Props = {
  data: MeetingViewData;
  pending: boolean;
  act: ReturnType<typeof useMeetingAction>["act"];
  onReprocess: () => void;
};

/** "30 Des 2026, 14.05 · Durasi 01:30:00 · Whisper large-v3" */
function metaLine(data: MeetingViewData) {
  return [
    fmtDateTime(new Date(data.createdAt)),
    data.durationSec ? `Durasi ${fmtTime(data.durationSec)}` : null,
    data.whisperModel.replace("whisper-", "Whisper "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function MeetingHeader({ data, pending, act, onReprocess }: Props) {
  const hasTranscript = data.segments.length > 0;
  const canReprocess = (data.status === "done" || data.status === "error") && hasTranscript;
  const remove = () => {
    if (!confirm(`Hapus "${data.title}" beserta transkripnya?`)) return;
    act(() => deleteMeeting(data.id));
  };
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 flex-1">
        <Label>{metaLine(data)}</Label>
        <EditableTitle title={data.title} onSave={(t) => act(() => renameMeeting(data.id, t))} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {hasTranscript && <DownloadMenu id={data.id} />}
        {canReprocess && (
          <GhostButton disabled={pending} onClick={onReprocess}>
            <Sparkles className="size-3.5" /> Proses ulang
          </GhostButton>
        )}
        <button
          onClick={remove}
          disabled={pending}
          className="grid size-10 place-items-center rounded-full border text-signal disabled:opacity-40"
          aria-label="Hapus rapat"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </header>
  );
}
