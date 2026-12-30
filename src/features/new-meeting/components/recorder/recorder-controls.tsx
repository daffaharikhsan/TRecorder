"use client";

import { Mic, Pause, Play, Square } from "lucide-react";
import type { Recording } from "@/features/new-meeting/hooks/use-recording";

function RecordingButtons({ paused, onStop, onTogglePause }: { paused: boolean; onStop: () => void; onTogglePause: () => void }) {
  return (
    <>
      <button
        onClick={onStop}
        className="grid size-16 place-items-center rounded-full bg-signal text-signal-foreground"
        aria-label="Selesai rekam"
      >
        <Square className="size-5 fill-current" />
      </button>
      <button onClick={onTogglePause} className="grid size-12 place-items-center rounded-full border" aria-label={paused ? "Lanjut" : "Jeda"}>
        {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
      </button>
    </>
  );
}

function StartButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="grid size-16 place-items-center rounded-full bg-signal text-signal-foreground disabled:opacity-40"
      aria-label="Mulai rekam"
    >
      <Mic className="size-6" />
    </button>
  );
}

type Props = { active: boolean; busy: boolean; recording: Pick<Recording, "paused" | "saved" | "start" | "stop" | "togglePause"> };

export function RecorderControls({ active, busy, recording: r }: Props) {
  return (
    <div className="mt-6 flex items-center gap-4">
      {active ? (
        <RecordingButtons paused={r.paused} onStop={r.stop} onTogglePause={r.togglePause} />
      ) : (
        <StartButton disabled={busy} onClick={r.start} />
      )}
      <div className="label-mono ml-auto text-right text-muted-foreground">
        {active ? (
          <>{r.saved} bagian<br />tersimpan aman</>
        ) : (
          <>Tersimpan otomatis<br />tiap 10 menit</>
        )}
      </div>
    </div>
  );
}
