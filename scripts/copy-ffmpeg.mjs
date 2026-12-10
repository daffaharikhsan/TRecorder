// Salin ffmpeg.wasm (core + worker) ke public/ffmpeg agar disajikan dari domain sendiri.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const out = "public/ffmpeg";
mkdirSync(out, { recursive: true });
const sources = [
  ["node_modules/@ffmpeg/core/dist/esm", (f) => f.startsWith("ffmpeg-core.")],
  ["node_modules/@ffmpeg/ffmpeg/dist/esm", (f) => f.endsWith(".js")],
];
for (const [dir, keep] of sources) {
  if (!existsSync(dir)) throw new Error(`${dir} tidak ada — jalankan npm install`);
  for (const f of readdirSync(dir).filter(keep)) cpSync(join(dir, f), join(out, f));
}
console.log("ffmpeg.wasm disalin ke", out);
