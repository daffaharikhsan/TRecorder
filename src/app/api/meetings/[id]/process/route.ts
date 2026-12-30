import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { UnauthorizedError, requireSession } from "@/lib/session";
import { ensureProcessing } from "@/lib/start-processing";

/** Dipanggil halaman rapat: hidupkan (lagi) proses di server bila rapat masih "processing". */
export async function POST(_req: Request, ctx: RouteContext<"/api/meetings/[id]/process">) {
  try {
    await requireSession();
    const { id } = await ctx.params;
    const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, id), columns: { status: true } });
    if (!meeting) return NextResponse.json({ error: "Rapat tidak ditemukan" }, { status: 404 });
    if (meeting.status === "processing") await ensureProcessing(id);
    return NextResponse.json({ status: meeting.status });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error(e);
    return NextResponse.json({ error: "Gagal memulai proses di server" }, { status: 500 });
  }
}
