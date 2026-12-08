// Aplica las migraciones de ./drizzle a Neon. Uso: npm run db:migrate (lee .env.local).
// La tabla de control vive en make_one, no en el esquema "drizzle" por defecto: la base neondb es
// compartida y otro proyecto con Drizzle pisaría el historial.
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL en .env.local");
  process.exit(1);
}

const db = drizzle(neon(process.env.DATABASE_URL));
await migrate(db, {
  migrationsFolder: "./drizzle",
  migrationsSchema: "make_one",
  migrationsTable: "__drizzle_migrations",
});
console.log("Migraciones aplicadas en make_one.");
