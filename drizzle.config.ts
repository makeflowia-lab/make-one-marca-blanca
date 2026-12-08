import { defineConfig } from "drizzle-kit";

// Make One comparte la base neondb: todo lo suyo vive en el esquema "make_one" para no
// mezclarse con lo que otros proyectos creen en "public".
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["make_one"],
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
});
