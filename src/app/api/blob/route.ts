import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { requireSession } from "@/features/auth/server/require-session";

/** Memberi token unggah langsung browser → Vercel Blob (melewati batas body 4,5 MB). */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        await requireSession();
        if (!/^meetings\/[0-9a-f-]{36}\/\d+\.ogg$/.test(pathname)) throw new Error("Path tidak valid");
        return {
          allowedContentTypes: ["audio/ogg"],
          maximumSizeInBytes: 30 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal" }, { status: 400 });
  }
}
