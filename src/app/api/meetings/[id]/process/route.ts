import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { unauthorizedResponse } from "@/features/auth/server/unauthorized-response";
import { isMeetingId } from "@/features/meetings/lib/meeting-id";
import { ensureProcessing } from "@/features/processing/workflow/start-processing";
import { loggable } from "@/shared/lib/error-message";
import { jsonError } from "@/shared/lib/json-error";

/** Dipanggil halaman rapat: hidupkan (lagi) proses di server bila rapat masih "processing". */
export async function POST(_req: Request, ctx: RouteContext<"/api/meetings/[id]/process">) {
  try {
    await requireSession();
    const { id } = await ctx.params;
    if (!isMeetingId(id)) return jsonError("Rapat tidak ditemukan", 404);
    const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, id), columns: { status: true } });
    if (!meeting) return jsonError("Rapat tidak ditemukan", 404);
    if (meeting.status === "processing") await ensureProcessing(id);
    return NextResponse.json({ status: meeting.status });
  } catch (e) {
    const denied = unauthorizedResponse(e);
    if (denied) return denied;
    console.error(loggable(e));
    return jsonError("Gagal memulai proses di server", 500);
  }
}
