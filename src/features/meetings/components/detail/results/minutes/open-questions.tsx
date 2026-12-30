import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function OpenQuestions({ questions }: { questions: string[] }) {
  if (!questions.length) return null;
  return (
    <Panel>
      <Label>Pertanyaan terbuka</Label>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
        {questions.map((q, i) => (
          <li key={i}>{q}</li>
        ))}
      </ul>
    </Panel>
  );
}
