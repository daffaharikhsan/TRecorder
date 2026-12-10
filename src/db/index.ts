import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function create() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum diisi (lihat .env.example)");
  return drizzle({ client: neon(process.env.DATABASE_URL), schema });
}

type Database = ReturnType<typeof create>;
let instance: Database | undefined;

// Koneksi dibuat saat pertama dipakai, sehingga build tetap jalan tanpa DATABASE_URL.
export const db = new Proxy({} as Database, {
  get(_, prop) {
    instance ??= create();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
