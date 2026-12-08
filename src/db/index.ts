import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("Falta DATABASE_URL. Cópiala en .env.local (ver .env.example).");
}

// Cliente crudo de Neon: solo para transacciones no interactivas (sql.transaction([...])).
export const sqlNeon = neon(url);
export const db = drizzle(sqlNeon, { schema });
export { schema };
