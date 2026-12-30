import "server-only";
import { fileBase } from "@/features/exports/lib/file-base";
import { toMarkdown } from "@/features/exports/lib/to-markdown";
import { toSrt } from "@/features/exports/lib/to-srt";
import { toText } from "@/features/exports/lib/to-text";
import { toDocx } from "@/features/exports/server/to-docx";
import type { ExportData } from "@/features/exports/types";

type Format = {
  contentType: string;
  render: (d: ExportData) => BodyInit | Promise<BodyInit>;
};

const FORMATS = {
  docx: {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    render: async (d) => new Uint8Array(await toDocx(d)),
  },
  md: { contentType: "text/markdown; charset=utf-8", render: toMarkdown },
  txt: { contentType: "text/plain; charset=utf-8", render: toText },
  srt: { contentType: "application/x-subrip; charset=utf-8", render: toSrt },
} satisfies Record<string, Format>;

export type ExportFormat = keyof typeof FORMATS;
export const isExportFormat = (f: string): f is ExportFormat => Object.hasOwn(FORMATS, f);

/** Respons unduhan rapat dalam format yang diminta. */
export async function exportResponse(data: ExportData, format: ExportFormat) {
  const { contentType, render } = FORMATS[format];
  const name = `${fileBase(data.title)}.${format}`;
  return new Response(await render(data), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
