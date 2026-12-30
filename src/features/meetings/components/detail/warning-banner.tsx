import { TriangleAlert } from "lucide-react";

export function WarningBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-3xl border border-signal/40 px-5 py-4 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-signal" />
      <div className="flex-1">
        <div>{message}</div>
        <div className="mt-1 text-muted-foreground">Transkrip aman. Coba lagi lewat “Proses ulang”.</div>
      </div>
    </div>
  );
}
