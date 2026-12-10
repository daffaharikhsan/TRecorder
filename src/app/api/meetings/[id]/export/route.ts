import { NextResponse } from "next/server";
import { toDocx } from "@/lib/export-docx";
import { type ExportData, fileBase, toMarkdown, toSrt, toText } from "@/lib/export-text";
import { getMeetingDetail } from "@/lib/meetings";
import { UnauthorizedError, requireSession } from "@/lib/session";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  srt: "application/x-subrip; charset=utf-8",
} as const;

export async function GET(req: Request, ctx: RouteContext<"/api/meetings/[id]/export">) {
  try {
    await requireSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: e.message }, { status: 401 });
    throw e;
  }
  const { id } = await ctx.params;
  const format = new URL(req.url).searchParams.get("format") ?? "docx";
  if (!Object.hasOwn(TYPES, format) || !/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Format tidak dikenal" }, { status: 400 });
  const d = await getMeetingDetail(id);
  if (!d) return NextResponse.json({ error: "Rapat tidak ditemukan" }, { status: 404 });

  const data: ExportData = {
    title: d.meeting.title,
    createdAt: d.meeting.createdAt.toISOString(),
    durationSec: d.meeting.durationSec,
    segments: d.segments,
    participants: d.participants,
    minutes: d.minutes,
    tidy: d.tidy,
    translation: d.translation,
  };
  const f = format as keyof typeof TYPES;
  const body =
    f === "docx" ? new Uint8Array(await toDocx(data)) : f === "md" ? toMarkdown(data) : f === "srt" ? toSrt(data) : toText(data);
  const name = `${fileBase(data.title)}.${f}`;
  return new Response(body, {
    headers: {
      "Content-Type": TYPES[f],
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
