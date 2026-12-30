"use client";

import { cn } from "@/shared/lib/utils";

export function Toggle({
  on,
  onChange,
  disabled,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-40",
        on ? "border-foreground bg-foreground" : "border-input bg-transparent",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all",
          on ? "left-[22px] bg-background" : "left-[3px] bg-muted-foreground",
        )}
      />
    </button>
  );
}
