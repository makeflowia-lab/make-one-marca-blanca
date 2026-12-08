// Carga un extracto de Overture Maps Places (JSON por líneas) a make_one.open_places y registra la zona.
//
//   node --env-file=.env.local scripts/datos/importar-overture.mjs <extracto.json> "Overture 2026-09-23.1" "Tuxtla Gutiérrez" minLng minLat maxLng maxLat
//
// El extracto sale de scripts/datos/extraer-overture.py (DuckDB sobre el S3 público de Overture),
// con cualquier giro. La app carga zonas nuevas por su cuenta (src/features/zonas).
// Licencias por fuente: CDLA-Permissive-2.0, Apache-2.0 y CC0.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { guardarOverture, registrarZona } from "../../src/features/zonas/guardar.ts";

const [ruta, edicion, nombre, minLng, minLat, maxLng, maxLat] = process.argv.slice(2);
if (!ruta || !edicion || !nombre || !maxLat) {
  console.error('Uso: importar-overture.mjs <extracto.json> "Overture 2026-09-23.1" "Zona" minLng minLat maxLng maxLat');
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);
const lugares = readFileSync(ruta, "utf8")
  .split(/\r?\n/)
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l));
const guardados = await guardarOverture(sql, lugares, edicion);
await registrarZona(sql, { nombre, fuente: "overture", edicion, minLat: Number(minLat), minLng: Number(minLng), maxLat: Number(maxLat), maxLng: Number(maxLng), lugares: guardados });
console.log(`${edicion} · ${nombre}: ${guardados.toLocaleString("es-MX")} lugares de ${lugares.length.toLocaleString("es-MX")} líneas.`);
