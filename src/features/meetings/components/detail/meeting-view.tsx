"use client";

import { useState } from "react";
import { finalizeUpload } from "@/features/meetings/actions/finalize-upload";
import { reprocessMeeting } from "@/features/meetings/actions/reprocess-meeting";
import { retryMeeting } from "@/features/meetings/actions/retry-meeting";
import { toggleActionItem } from "@/features/meetings/actions/toggle-action-item";
import { MeetingHeader } from "@/features/meetings/components/detail/meeting-header";
import { ProgressPanel } from "@/features/meetings/components/detail/progress/progress-panel";
import { ReprocessDialog } from "@/features/meetings/components/detail/reprocess/reprocess-dialog";
import { Results } from "@/features/meetings/components/detail/results/results";
import { UploadIncomplete } from "@/features/meetings/components/detail/upload-incomplete";
import { WarningBanner } from "@/features/meetings/components/detail/warning-banner";
import { useMeetingAction } from "@/features/meetings/hooks/use-meeting-action";
import { useProcessing } from "@/features/meetings/hooks/use-processing";
import type { MeetingViewData } from "@/features/meetings/types";

export function MeetingView({ data }: { data: MeetingViewData }) {
  const { pending, act } = useMeetingAction();
  const [reprocess, setReprocess] = useState(false);
  const note = useProcessing(data.id, data.status === "processing");
  const { status } = data;
  const hasTranscript = data.segments.length > 0;

  return (
    <div className="space-y-5">
      <MeetingHeader data={data} pending={pending} act={act} onReprocess={() => setReprocess(true)} />
      {status === "uploading" && (
        <UploadIncomplete chunks={data.chunks.length} pending={pending} onProcess={() => act(() => finalizeUpload(data.id))} />
      )}
      {(status === "processing" || status === "error") && (
        <ProgressPanel data={data} note={note} pending={pending} onRetry={() => act(() => retryMeeting(data.id))} />
      )}
      {status === "done" && data.error && <WarningBanner message={data.error} />}
      {hasTranscript && <Results data={data} onToggle={(id, done) => act(() => toggleActionItem(id, done))} />}
      {reprocess && (
        <ReprocessDialog
          data={data}
          onClose={() => setReprocess(false)}
          busy={pending}
          onSubmit={(input) => act(() => reprocessMeeting(data.id, input), () => setReprocess(false))}
        />
      )}
    </div>
  );
}
