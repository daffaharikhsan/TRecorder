import { TabHeader } from "@/features/meetings/components/detail/results/tab-header";
import { Panel } from "@/shared/ui/panel";

export function RawTab({ text, partial }: { text: string; partial: boolean }) {
  return (
    <Panel>
      <TabHeader
        label="Output Whisper apa adanya"
        hint={<>Tanpa timestamp, tanpa perapian, tanpa penanda.{partial && " Masih bertambah selama proses berjalan."}</>}
        text={text}
      />
      <p className="mt-5 whitespace-pre-wrap rounded-2xl bg-secondary p-5 leading-relaxed">{text}</p>
    </Panel>
  );
}
