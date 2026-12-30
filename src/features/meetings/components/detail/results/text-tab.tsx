import { MarkedText } from "@/features/meetings/components/detail/results/marked-text";
import { TabHeader } from "@/features/meetings/components/detail/results/tab-header";
import { Panel } from "@/shared/ui/panel";

export function TextTab({ label, hint, text }: { label: string; hint: string; text: string }) {
  return (
    <Panel>
      <TabHeader label={label} hint={hint} text={text} />
      <div className="mt-5 space-y-4 leading-relaxed">
        {text.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="whitespace-pre-wrap">
            <MarkedText text={p.trim()} />
          </p>
        ))}
      </div>
    </Panel>
  );
}
