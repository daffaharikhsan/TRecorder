"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export function CopyButton({ text, big, className }: { text: string; big?: boolean; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <button
      type="button"
      disabled={!text}
      onClick={copy}
      className={cn(
        "label-mono inline-flex shrink-0 items-center gap-2 rounded-full transition-colors disabled:opacity-40",
        big
          ? "bg-foreground px-5 py-3 text-background hover:opacity-90"
          : "border px-4 py-2 text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {done ? "Tersalin" : big ? "Salin semua" : "Salin"}
    </button>
  );
}
