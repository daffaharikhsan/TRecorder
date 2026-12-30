/** Sorot penanda [kurang jelas]/[tidak terdengar]/(perlu konfirmasi) di teks LLM. */
export function MarkedText({ text }: { text: string }) {
  const parts = text.split(/(\[kurang jelas\]|\[tidak terdengar\]|\(perlu konfirmasi\))/gi);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="label-mono mx-0.5 rounded-full border border-dashed border-signal/60 px-2 py-0.5 text-[10px] text-signal">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
