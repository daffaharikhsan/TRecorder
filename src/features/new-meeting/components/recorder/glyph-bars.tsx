"use client";

import { useEffect, useRef } from "react";

const BASE = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 25, 65, 90, 40, 75, 55, 30, 85, 60, 45, 95, 35, 70, 50, 80, 40, 60, 30];

/**
 * Strip cahaya ala Glyph. Saat `levelRef` diisi (0–1), tinggi bar mengikuti volume
 * secara langsung lewat DOM (tanpa render ulang React tiap frame).
 */
export function GlyphBars({ levelRef, active }: { levelRef?: React.RefObject<number>; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active || !levelRef) return;
    let raf = 0;
    let smooth = 0;
    const bars = Array.from(box.current?.children ?? []) as HTMLElement[];
    const loop = (t: number) => {
      smooth = smooth * 0.7 + (levelRef.current ?? 0) * 0.3;
      bars.forEach((b, i) => {
        const wobble = 0.55 + 0.45 * Math.sin(t / 180 + i * 1.7);
        const h = 12 + (BASE[i] / 100) * 88 * Math.min(1, smooth * 1.4) * wobble;
        b.style.height = `${h}%`;
        b.style.opacity = String(0.35 + Math.min(0.65, smooth * 1.5));
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, levelRef]);

  return (
    <div ref={box} className="flex h-16 items-center justify-between" aria-hidden>
      {BASE.map((h, i) => (
        <span
          key={i}
          className="w-1.5 rounded-full bg-foreground transition-[height] duration-75"
          style={{ height: active ? "12%" : `${Math.max(8, h * 0.25)}%`, opacity: active ? 0.4 : 0.25 }}
        />
      ))}
    </div>
  );
}
