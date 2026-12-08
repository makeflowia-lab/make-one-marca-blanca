// Prueba de «Mi ubicación» con tope (1-nov-2026): negociosDelEntorno() y armarGrupo() reales contra PGlite con los
// negocios reales de Overture (NDJSON del contenedor). Compara el resultado con tope contra el de sin tope.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = process.env.APP_RAIZ;
const requerir = createRequire(path.join(process.env.PGLITE_DIR, "package.json"));
const { PGlite } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite")).href);
const { pg_trgm } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite/contrib/pg_trgm")).href);
const pg = new PGlite({ extensions: { pg_trgm } });
globalThis.__pglite = pg;
for (const archivo of readdirSync(path.join(RAIZ, "drizzle")).filter((a) => a.endsWith(".sql")).sort()) {
  for (const s of readFileSync(path.join(RAIZ, "drizzle", archivo), "utf8").split("--> statement-breakpoint")) if (s.trim()) await pg.exec(s);
}
process.env.DATABASE_URL = "postgres://simulada";
globalThis.fetch = async () => new Response("<Prefix>release/2026-10-21.0/</Prefix>");

let fallas = 0;
let n = 0;
const ok = (cond, texto) => {
  n++;
  console.log(cond ? "  ✔" : "  ✘", texto);
  if (!cond) fallas++;
};

const NDJSON = readFileSync(process.env.NDJSON, "utf8");
globalThis.__zonas = { fetch: async () => new Response(NDJSON) };
const { cargarZona } = await import(pathToFileURL(path.join(RAIZ, "src/features/zonas/cargar.ts")).href);
await cargarZona({ minLat: 16.75, maxLat: 16.76, minLng: -93.12, maxLng: -93.11 }, "Tuxtla centro");

const { lugaresCercanos, unirFuentes } = await import(pathToFileURL(path.join(RAIZ, "src/features/analisis/grupo.ts")).href);
const { negociosDelEntorno } = await import(pathToFileURL(path.join(RAIZ, "src/features/mapa/entorno.ts")).href);
const [{ familia, c }] = (await pg.query("SELECT familia, count(*)::int AS c FROM make_one.open_places WHERE familia IS NOT NULL GROUP BY familia ORDER BY c DESC LIMIT 1")).rows;
const centro = { lat: 16.755, lng: -93.115, name: "Negocio de prueba", website: null, openDataSource: null, openDataId: null, familia };
console.log(`Giro más denso: ${familia} (${c} negocios)`);

console.log("1) Sin tope (análisis) se lee todo el giro");
const todos = await lugaresCercanos(centro.lat, centro.lng, 12_000, familia);
ok(todos.length === c, `lugaresCercanos sin límite trae los ${c}`);

console.log("2) Con límite trae los más cercanos, en el mismo orden");
const pocos = await lugaresCercanos(centro.lat, centro.lng, 12_000, familia, 10);
ok(pocos.length === Math.min(10, c), "trae 10");
ok(pocos.every((l, i) => l.distanciaM === todos[i].distanciaM), "son los 10 más cercanos (mismas distancias que sin límite; empates pueden cambiar de lugar)");
console.log("   distancias:", pocos.map((l) => l.distanciaM).join(", "), "| sin límite:", todos.slice(0, 10).map((l) => l.distanciaM).join(", "));

console.log("3) unirFuentes con tope = los primeros de sin tope");
const sinTope = unirFuentes(centro, todos);
const conTope = unirFuentes(centro, todos, 5);
ok(conTope.length === Math.min(6, sinTope.length), `se detiene al pasar el tope (${conTope.length})`);
ok(conTope.slice(0, 5).every((l, i) => l.id === sinTope[i].id), "los primeros 5 son los mismos");

console.log("4) negociosDelEntorno real");
const e = await negociosDelEntorno("00000000-0000-0000-0000-000000000000", centro);
ok(e.negocios.length === Math.min(600, sinTope.length), `muestra ${e.negocios.length} (sin tope serían ${sinTope.length}, máximo 600)`);
ok(e.negocios.every((x, i) => x.id === `${sinTope[i].source}:${sinTope[i].sourceId}`), "mismos negocios y orden que antes del cambio");
ok(e.recortado === (sinTope.length > 600 || todos.length >= 2400), `recortado = ${e.recortado}`);

console.log(`\n${n - fallas}/${n} correctas`);
process.exit(fallas ? 1 : 0);
