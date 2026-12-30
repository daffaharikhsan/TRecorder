import { CopyButton } from "@/shared/ui/copy-button";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function Summary({ text, copyText }: { text: string; copyText: string }) {
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <Label>Ringkasan</Label>
        <CopyButton text={copyText} />
      </div>
      <p className="mt-3 whitespace-pre-wrap leading-relaxed">{text}</p>
    </Panel>
  );
}
