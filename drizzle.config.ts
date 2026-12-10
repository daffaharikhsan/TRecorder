import { defineConfig } from "drizzle-kit";

// drizzle-kit tidak membaca .env.local otomatis.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* tidak ada .env.local — pakai env yang sudah ada */
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
