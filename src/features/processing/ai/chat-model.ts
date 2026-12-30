import "server-only";
import { groq } from "@/features/processing/ai/groq-client";
import type { Tier } from "@/features/processing/ai/llm-models";

export type ChatOpts = { system: string; user: string; maxTokens?: number; tier?: Tier };
export type JsonSpec = { name: string; schema: Record<string, unknown> };

const isGptOss = (model: string) => model.startsWith("openai/gpt-oss");

/** Selain gpt-oss: skema ditulis di prompt (hasilnya tetap divalidasi pemanggil). */
function systemPrompt(system: string, gptOss: boolean, json?: JsonSpec) {
  if (!json || gptOss) return system;
  return `${system}\n\nBalas HANYA dengan JSON valid sesuai skema berikut:\n${JSON.stringify(json.schema)}`;
}

function responseFormat(gptOss: boolean, json?: JsonSpec) {
  if (!json) return {};
  if (!gptOss) return { response_format: { type: "json_object" as const } };
  return { response_format: { type: "json_schema" as const, json_schema: { name: json.name, schema: json.schema, strict: true } } };
}

/** Satu panggilan ke satu model; gagal bila respons kosong atau terpotong. */
export async function callModel(model: string, { system, user, maxTokens = 4000 }: ChatOpts, json?: JsonSpec) {
  const gptOss = isGptOss(model);
  const res = await groq().chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt(system, gptOss, json) },
      { role: "user", content: user },
    ],
    temperature: 0.2,
    max_completion_tokens: maxTokens,
    reasoning_effort: "low",
    // gpt-oss: buang penalaran dari respons; Qwen: sembunyikan blok <think>.
    ...(gptOss ? { include_reasoning: false } : { reasoning_format: "hidden" as const }),
    ...responseFormat(gptOss, json),
  });

  const choice = res.choices[0];
  const text = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!text) throw new Error("Respons model kosong");
  if (choice.finish_reason === "length") throw new Error("Respons model terpotong (bagian terlalu panjang)");
  return text;
}
