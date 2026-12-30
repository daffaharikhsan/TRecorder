import { GhostButton } from "@/shared/ui/ghost-button";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

type Props = { chunks: number; pending: boolean; onProcess: () => void };

/** Rapat yang unggahannya terputus: proses yang ada, atau hapus. */
export function UploadIncomplete({ chunks, pending, onProcess }: Props) {
  return (
    <Panel className="space-y-4">
      <Label>Unggahan belum selesai</Label>
      <p className="text-sm text-muted-foreground">
        {chunks
          ? `${chunks} potongan audio sudah tersimpan. Rekaman/unggahan mungkin terputus — proses bagian yang sudah ada, atau hapus rapat ini.`
          : "Belum ada audio yang tersimpan untuk rapat ini."}
      </p>
      {chunks > 0 && (
        <GhostButton disabled={pending} onClick={onProcess}>
          Proses yang sudah terunggah
        </GhostButton>
      )}
    </Panel>
  );
}
