import { cn } from "@/shared/lib/utils";

export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("label-mono text-muted-foreground", className)}>{children}</div>;
}
