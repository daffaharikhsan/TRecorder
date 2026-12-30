// Pemindaian kebocoran data tanpa jaringan: `npm run scan` (jalankan setelah `npm run build`).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SECRET = /gsk_[A-Za-z0-9]{20,}|vercel_blob_rw_[A-Za-z0-9]{10,}|npg_[A-Za-z0-9]{8,}|postgres(?:ql)?:\/\/[^\s"':]+:[^\s"'@]+@|-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\\[rn]|\s)*[A-Za-z0-9+/]{40}/;
const SERVER_ENV = ["GROQ_API_KEY", "APP_PASSWORD", "SESSION_SECRET", "DATABASE_URL", "BLOB_READ_WRITE_TOKEN"];
/** Boleh tanpa sesi: masuk & keluar. */
const PUBLIC_ACTIONS = new Set(["src/features/auth/actions.ts"]);

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
const sourceFiles = () => git("ls-files", "--cached", "--others", "--exclude-standard").split("\n").filter((f) => f && existsSync(f));

function filesIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

/** Isi .env.local dicari apa adanya di bundel; nilainya tidak pernah dicetak. */
function localSecrets() {
  if (!existsSync(".env.local")) return [];
  return readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^(\w+)\s*=\s*"?([^"]*)"?\s*$/))
    .filter((m) => m && SERVER_ENV.includes(m[1]) && m[2].length >= 8)
    .map((m) => ({ name: m[1], value: m[2] }));
}

function scanSource() {
  return sourceFiles().filter((f) => SECRET.test(readFileSync(f, "utf8"))).map((f) => `Rahasia tertulis di ${f}`);
}

function scanHistory() {
  const patches = git("log", "--all", "-p", "--no-color", "--", ".", ":!package-lock.json");
  const envFiles = git("log", "--all", "--name-only", "--format=").split("\n").filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".example"));
  return [...(SECRET.test(patches) ? ["Rahasia ada di riwayat git"] : []), ...new Set(envFiles.map((f) => `${f} pernah di-commit`))];
}

function scanActions() {
  const isAction = (code) => /^\s*["']use server["']/.test(code);
  return sourceFiles()
    .filter((f) => /^src\/.*\.tsx?$/.test(f) && !PUBLIC_ACTIONS.has(f))
    .filter((f) => {
      const code = readFileSync(f, "utf8");
      const exported = code.match(/export async function/g)?.length ?? 0;
      return isAction(code) && (code.match(/await requireSession\(\)/g)?.length ?? 0) < exported;
    })
    .map((f) => `Server action tanpa requireSession: ${f}`);
}

function scanBundle() {
  const secrets = localSecrets();
  return filesIn(".next/static").flatMap((f) => {
    const code = readFileSync(f, "utf8");
    if (f.endsWith(".map")) return [`Source map terpublikasi: ${f}`];
    if (SECRET.test(code)) return [`Rahasia di bundel browser: ${f}`];
    return secrets.filter((s) => code.includes(s.value)).map((s) => `Nilai ${s.name} di bundel browser: ${f}`);
  });
}

const CHECKS = { "Kode sumber": scanSource, "Riwayat git": scanHistory, "Server action": scanActions, "Bundel browser": scanBundle };

if (!existsSync(".next/static")) console.warn("Peringatan: belum ada hasil build, bundel browser tidak diperiksa.");
let problems = 0;
for (const [name, check] of Object.entries(CHECKS)) {
  const found = check();
  problems += found.length;
  console.log(`${found.length ? "✗" : "✓"} ${name}`);
  for (const f of found) console.log(`  - ${f}`);
}
process.exitCode = problems ? 1 : 0;
