"use client";

import { useState } from "react";

export type Terms = ReturnType<typeof useTerms>;

/** Daftar istilah khusus beserta istilah yang sedang diketik. */
export function useTerms() {
  const [list, setList] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  /** Masukkan yang sedang diketik ke daftar (boleh beberapa, dipisah koma). */
  const commit = () => {
    const parts = draft.split(",").map((t) => t.trim()).filter(Boolean);
    if (parts.length) setList((t) => [...new Set([...t, ...parts])]);
    setDraft("");
  };
  const remove = (term: string) => setList((t) => t.filter((x) => x !== term));
  /** Termasuk yang masih diketik. */
  const all = () => (draft.trim() ? [...list, draft.trim()] : list);

  return { list, draft, setDraft, commit, remove, all };
}
