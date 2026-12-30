export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    // <div>, bukan <label>: label yang membungkus tombol (pill, hapus istilah) membuat klik
    // di area kosong ikut menekan tombol pertama di dalamnya.
    <div className="block space-y-2">
      <span className="flex items-baseline gap-2 text-sm font-medium">
        {label} {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </div>
  );
}
