import { unauthorizedResponse } from "@/features/auth/server/unauthorized-response";
import { requireSession } from "@/features/auth/server/require-session";
import { exportResponse, isExportFormat } from "@/features/exports/server/render-export";
import { isMeetingId } from "@/features/meetings/lib/meeting-id";
import { getMeetingDetail } from "@/features/meetings/server/get-meeting-detail";
import { toExportData } from "@/features/meetings/server/meeting-mappers";
import { jsonError } from "@/shared/lib/json-error";

export async function GET(req: Request, ctx: RouteContext<"/api/meetings/[id]/export">) {
  try {
    await requireSession();
  } catch (e) {
    const denied = unauthorizedResponse(e);
    if (denied) return denied;
    throw e;
  }
  const { id } = await ctx.params;
  const format = new URL(req.url).searchParams.get("format") ?? "docx";
  if (!isExportFormat(format) || !isMeetingId(id)) return jsonError("Format tidak dikenal", 400);
  const detail = await getMeetingDetail(id);
  if (!detail) return jsonError("Rapat tidak ditemukan", 404);
  return exportResponse(toExportData(detail), format);
}
