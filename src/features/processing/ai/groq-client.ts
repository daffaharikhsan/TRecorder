import "server-only";
import Groq from "groq-sdk";

let client: Groq | undefined;
export function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY belum diisi");
  // Tanpa retry SDK: saat 429 SDK tidur selama `retry-after` (bisa >30 menit) di dalam fungsi, sehingga
  // fungsi mati kena batas durasi. Menunggu kuota dan mengulang gangguan dilakukan workflow.
  return (client ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 120_000 }));
}
