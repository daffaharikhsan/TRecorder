import { ActionItems } from "@/features/meetings/components/detail/results/minutes/action-items";
import { Decisions } from "@/features/meetings/components/detail/results/minutes/decisions";
import { OpenQuestions } from "@/features/meetings/components/detail/results/minutes/open-questions";
import { Participants } from "@/features/meetings/components/detail/results/minutes/participants";
import { Summary } from "@/features/meetings/components/detail/results/minutes/summary";
import { Topics } from "@/features/meetings/components/detail/results/minutes/topics";
import { minutesMarkdown } from "@/features/exports/lib/minutes-markdown";
import { participantLines } from "@/features/exports/lib/participant-lines";
import type { MeetingViewData } from "@/features/meetings/types";

type Props = {
  data: MeetingViewData;
  minutes: NonNullable<MeetingViewData["minutes"]>;
  onToggle: (id: number, done: boolean) => void;
};

export function MinutesTab({ data, minutes: m, onToggle }: Props) {
  const copyText = `# ${data.title}\n\n${minutesMarkdown(m, participantLines(data))}`;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        <Summary text={m.summary} copyText={copyText} />
        <Topics topics={m.topics} />
        <Decisions decisions={m.decisions} />
      </div>
      <div className="space-y-5">
        <ActionItems items={m.actionItems} onToggle={onToggle} />
        <Participants people={data.participants} />
        <OpenQuestions questions={m.openQuestions} />
      </div>
    </div>
  );
}
