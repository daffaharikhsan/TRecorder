import { LogoMark } from "@/shared/ui/logo-mark";
import { cn } from "@/shared/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-6" />
      <span className="font-dot text-2xl font-extrabold tracking-wider">TRECORDER</span>
    </div>
  );
}
