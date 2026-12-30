"use client";

import { Check } from "lucide-react";
import { ConfirmTag } from "@/features/meetings/components/detail/results/confirm-tag";
import type { MeetingViewData } from "@/features/meetings/types";
import { cn } from "@/shared/lib/utils";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

type Item = NonNullable<MeetingViewData["minutes"]>["actionItems"][number];
type OnToggle = (id: number, done: boolean) => void;

const itemMeta = (a: Item) => [a.pic && `PIC ${a.pic}`, a.due].filter(Boolean).join(" · ") || "PIC belum jelas";

function ActionItem({ item: a, onToggle }: { item: Item; onToggle: OnToggle }) {
  return (
    <li className="flex gap-3 py-3 first:pt-1">
      <button
        role="checkbox"
        aria-checked={a.done}
        aria-label={a.task}
        onClick={() => onToggle(a.id, !a.done)}
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
          a.done && "border-foreground bg-foreground text-background",
        )}
      >
        {a.done && <Check className="size-3.5" />}
      </button>
      <div className="min-w-0">
        <div className={cn(a.done && "text-muted-foreground line-through")}>
          {a.task}
          {a.needsConfirmation && <ConfirmTag />}
        </div>
        <div className="label-mono mt-1 text-muted-foreground">
          {itemMeta(a)}
        </div>
      </div>
    </li>
  );
}

export function ActionItems({ items, onToggle }: { items: Item[]; onToggle: OnToggle }) {
  return (
    <Panel>
      <Label>Action item</Label>
      {items.length ? (
        <ul className="mt-3 divide-y">
          {items.map((a) => (
            <ActionItem key={a.id} item={a} onToggle={onToggle} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Tidak ada action item yang tertangkap.</p>
      )}
    </Panel>
  );
}
