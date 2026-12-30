import { cn } from "@/shared/lib/utils";

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-[28px] border bg-card p-5 md:p-6", className)}>{children}</section>;
}
