import { cn } from "@/shared/lib/utils";

export function StatusDot({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        (status === "processing" || status === "uploading") && "bg-signal animate-blink-dot",
        status === "error" && "bg-signal",
        status === "done" && "bg-foreground/30",
      )}
    />
  );
}
