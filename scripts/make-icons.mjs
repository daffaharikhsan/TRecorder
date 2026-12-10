// Membuat ikon aplikasi dari logo dot-matrix "T" + titik REC.
// Jalankan manual bila logo diubah: `node scripts/make-icons.mjs` (butuh Microsoft Edge/Chrome untuk render PNG).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LOGO = ["#####", "..#..", "..#..", "..#..", "..#.r"];
const RED = "#E8372C";

/** SVG logo. pad = porsi tepi kosong; dim = warna titik redup ("none" = tanpa). */
function svg({ size = 512, bg = "#0B0B0B", fg = "#F2F2F2", dim = "rgba(255,255,255,0.10)", pad = 0.2, radius = 0 } = {}) {
  const n = LOGO.length;
  const step = (size * (1 - pad * 2)) / n;
  const r = step * 0.36;
  const o = (size - step * n) / 2 + step / 2;
  let dots = "";
  LOGO.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const fill = c === "#" ? fg : c === "r" ? RED : dim;
      if (fill !== "none") dots += `<circle cx="${+(o + x * step).toFixed(2)}" cy="${+(o + y * step).toFixed(2)}" r="${+r.toFixed(2)}" fill="${fill}"/>`;
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>${dots}</svg>`;
}

const root = resolve(import.meta.dirname, "..");
const browser = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(existsSync);
if (!browser) throw new Error("Edge/Chrome tidak ditemukan");

const tmp = mkdtempSync(join(tmpdir(), "trec-icons-"));
function png(out, px, opts) {
  const html = join(tmp, "i.html");
  writeFileSync(html, `<!doctype html><style>*{margin:0}body{background:transparent}</style>${svg({ size: px, ...opts })}`);
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--default-background-color=00000000",
    `--window-size=${px},${px}`,
    `--screenshot=${resolve(root, out)}`,
    pathToFileURL(html).href,
  ], { stdio: "ignore" });
  console.log("✓", out);
}

mkdirSync(join(root, "public/icons"), { recursive: true });
// Favicon: tanpa titik redup agar tegas di 16 px, sudut membulat.
writeFileSync(join(root, "src/app/icon.svg"), svg({ size: 64, dim: "none", pad: 0.1, radius: 14 }));
console.log("✓ src/app/icon.svg");
png("src/app/apple-icon.png", 180, {}); // iOS membulatkan sudut sendiri
png("public/icons/icon-192.png", 192, {});
png("public/icons/icon-512.png", 512, {});
png("public/icons/icon-maskable-512.png", 512, { pad: 0.3 }); // zona aman Android
rmSync(tmp, { recursive: true, force: true });
