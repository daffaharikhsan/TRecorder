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
