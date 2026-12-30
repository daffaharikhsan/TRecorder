import Link from "next/link";
import { Plus } from "lucide-react";

export function NewMeetingLink({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="label-mono flex items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-background"
    >
      <Plus className="size-4" /> Rapat baru
    </Link>
  );
}
