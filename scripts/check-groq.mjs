// Cek cepat model teks Groq yang dipakai TRecorder: apakah bisa dipanggil dengan pengaturan
// yang sama seperti di aplikasi, dan berapa sisa kuotanya (dibaca dari header respons).
// Pakai: tambahkan GROQ_API_KEY ke .env.local, lalu `node scripts/check-groq.mjs`.
// Hemat: tiap model hanya dipanggil sekali dengan prompt sangat pendek (~100 token).
import Groq from "groq-sdk";

try {
  process.loadEnvFile(".env.local");
} catch {}
if (!process.env.GROQ_API_KEY) {
  console.error("GROQ_API_KEY belum ada di .env.local");
  process.exit(1);
}

const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
const client = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["terjemahan"],
  properties: { terjemahan: { type: "string" } },
};

for (const model of MODELS) {
  const gptOss = model.startsWith("openai/gpt-oss");
  try {
    const { data, response } = await client.chat.completions
      .create({
        model,
        messages: [{ role: "user", content: "Terjemahkan ke Bahasa Indonesia: 我們下週一開會討論預算。" }],
        temperature: 0.2,
        max_completion_tokens: 300,
        reasoning_effort: "low",
        ...(gptOss ? { include_reasoning: false } : { reasoning_format: "hidden" }),
        response_format: { type: "json_schema", json_schema: { name: "uji", schema, strict: gptOss } },
      })
      .withResponse();
    const h = (k) => response.headers.get(k);
    const text = data.choices[0]?.message?.content ?? "";
    console.log(`\n✓ ${model}`);
    console.log(`  hasil      : ${text.replace(/\s+/g, " ").slice(0, 120)}`);
    console.log(`  JSON valid : ${(() => { try { JSON.parse(text); return "ya"; } catch { return "TIDAK"; } })()}`);
    console.log(`  token/menit: sisa ${h("x-ratelimit-remaining-tokens")} dari ${h("x-ratelimit-limit-tokens")}`);
    console.log(`  request/hari: sisa ${h("x-ratelimit-remaining-requests")} dari ${h("x-ratelimit-limit-requests")}`);
    console.log(`  token dipakai: ${data.usage?.total_tokens}`);
  } catch (e) {
    console.log(`\n✗ ${model}: ${e.status ?? ""} ${e.message}`);
  }
}
console.log("\nKuota HARIAN per model (TPD) tidak dikirim di header; lihat https://console.groq.com/settings/limits");
