"use client";

import { useState } from "react";

export function EditableTitle({ title, onSave }: { title: string; onSave: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const startEditing = () => {
    setValue(title);
    setEditing(true);
  };
  const save = () => {
    setEditing(false);
    if (value.trim() && value.trim() !== title) onSave(value);
  };

  if (!editing) {
    return (
      <h1
        className="mt-2 cursor-text text-3xl font-semibold tracking-tight break-words"
        title="Klik untuk ganti judul"
        role="button"
        tabIndex={0}
        onClick={startEditing}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          startEditing();
        }}
      >
        {title}
      </h1>
    );
  }
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setEditing(false);
      }}
      className="mt-2 w-full rounded-xl bg-transparent text-3xl font-semibold tracking-tight outline-none ring-1 ring-border"
    />
  );
}
