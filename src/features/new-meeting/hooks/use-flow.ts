"use client";

import { useState } from "react";
import { useLeaveWarning } from "@/features/new-meeting/hooks/use-leave-warning";
import type { Phase } from "@/features/new-meeting/lib/phase";

export type Progress = { label: string; ratio: number };
export type Flow = ReturnType<typeof useFlow>;

/** Tahap & progres yang dipakai bersama oleh alur rekam dan alur unggah. */
export function useFlow() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<Progress | null>(null);
  useLeaveWarning(phase);
  return { phase, setPhase, progress, setProgress, busy: phase !== "idle" };
}
