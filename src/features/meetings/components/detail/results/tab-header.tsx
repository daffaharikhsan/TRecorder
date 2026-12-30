import { CopyButton } from "@/shared/ui/copy-button";
import { Label } from "@/shared/ui/label";

/** Judul + keterangan tab teks, dengan tombol salin semua. */
export function TabHeader({ label, hint, text }: { label: string; hint: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Label>{label}</Label>
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </div>
      <CopyButton text={text} big />
    </div>
  );
}
