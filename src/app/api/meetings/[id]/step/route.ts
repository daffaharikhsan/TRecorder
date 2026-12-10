import { NextResponse } from "next/server";
import { runStep } from "@/lib/pipeline";
import { UnauthorizedError, requireSession } from "@/lib/session";

// Satu unit kerja per panggilan; transkripsi satu potongan 30 menit biasanya < 30 detik.
export const maxDuration = 300;

export async function POST(_req: Request, ctx: RouteContext<"/api/meetings/[id]/step">) {
  try {
    await requireSession();
    const { id } = await ctx.params;
    return NextResponse.json(await runStep(id));
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error(e);
    return NextResponse.json({ state: "retry", error: e instanceof Error ? e.message : "Gagal" }, { status: 500 });
  }
}
