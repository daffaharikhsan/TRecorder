import { cn } from "@/shared/lib/utils";

/** Barisan titik sebagai bar progres. */
export function DotProgress({ value, count = 40 }: { value: number; count?: number }) {
  const filled = Math.round(Math.min(1, Math.max(0, value)) * count);
  return (
    <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1.5" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            "aspect-square rounded-full",
            i < filled ? "bg-foreground" : "bg-foreground/12",
            i === filled && "bg-signal animate-blink-dot",
          )}
        />
      ))}
    </div>
  );
}
