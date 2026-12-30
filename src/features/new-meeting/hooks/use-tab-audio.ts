"use client";

import { useState, useSyncExternalStore } from "react";
import { canCaptureTab } from "@/features/new-meeting/audio/capture";

const noopSubscribe = () => () => {};

/** Pilihan menyertakan audio tab; hanya tersedia di browser desktop. */
export function useTabAudio() {
  const [include, setInclude] = useState(false);
  const supported = useSyncExternalStore(noopSubscribe, canCaptureTab, () => false);
  return { supported, include, setInclude, enabled: include && supported };
}
