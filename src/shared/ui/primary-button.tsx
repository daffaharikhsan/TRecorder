import { cn } from "@/shared/lib/utils";

export function PrimaryButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        "label-mono inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3.5 text-background transition-opacity hover:opacity-90 disabled:opacity-40",
        className,
      )}
    />
  );
}
