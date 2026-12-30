import "server-only";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { toTaiwan } from "@/features/processing/text/to-taiwan";

type Kind = "tidy" | "translation";

/** Hanya teks rapi (bahasa asli) atau terjemahan ke Mandarin; kanji Jepang dll. jangan diubah. */
const usesTaiwanScript = (kind: Kind, lang: string | null) => kind === "tidy" || /中文|mandarin/i.test(lang ?? "");

export async function saveDocument(meetingId: string, kind: Kind, lang: string | null, text: string) {
  const content = usesTaiwanScript(kind, lang) ? toTaiwan(text) : text;
  await db
    .insert(documents)
    .values({ meetingId, kind, lang, content })
    .onConflictDoUpdate({ target: [documents.meetingId, documents.kind], set: { lang, content, createdAt: new Date() } });
}
