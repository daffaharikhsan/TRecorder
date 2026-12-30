import { cn } from "@/shared/lib/utils";

export function GhostButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        "label-mono inline-flex items-center justify-center gap-2 rounded-full border px-5 py-2.5 transition-colors hover:border-foreground/50 disabled:opacity-40",
        className,
      )}
    />
  );
}
