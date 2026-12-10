"use client";

// Komponen dasar bergaya monokrom ala Nothing OS.
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-[28px] border bg-card p-5 md:p-6", className)}>{children}</section>;
}

export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("label-mono text-muted-foreground", className)}>{children}</div>;
}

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

export function Pill({
  active,
  children,
  onClick,
  disabled,
}: {
  active?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "label-mono shrink-0 rounded-full border px-4 py-2 transition-colors disabled:opacity-40",
        active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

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

export function StatusDot({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        (status === "processing" || status === "uploading") && "bg-signal animate-blink-dot",
        status === "error" && "bg-signal",
        status === "done" && "bg-foreground/30",
      )}
    />
  );
}

export function CopyButton({ text, big, className }: { text: string; big?: boolean; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={cn(
        "label-mono inline-flex shrink-0 items-center gap-2 rounded-full transition-colors disabled:opacity-40",
        big
          ? "bg-foreground px-5 py-3 text-background hover:opacity-90"
          : "border px-4 py-2 text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {done ? "Tersalin" : big ? "Salin semua" : "Salin"}
    </button>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-6" />
      <span className="font-dot text-2xl font-extrabold tracking-wider">TRECORDER</span>
    </div>
  );
}

const LOGO = ["#####", "..#..", "..#..", "..#..", "..#.r"];

/** Logo dot-matrix "T" + titik REC merah (sama dengan ikon aplikasi). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 50 50" className={className} aria-hidden>
      {LOGO.flatMap((row, y) =>
        [...row].map((c, x) => (
          <circle
            key={`${x}-${y}`}
            cx={5 + x * 10}
            cy={5 + y * 10}
            r={3.6}
            className={c === "#" ? "fill-foreground" : c === "r" ? "fill-signal" : "fill-foreground/10"}
          />
        )),
      )}
    </svg>
  );
}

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
