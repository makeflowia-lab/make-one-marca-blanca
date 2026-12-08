// Prueba de la búsqueda global con el código real (Clerk y Next simulados).
//   node --env-file=.env.local --experimental-loader ./scripts/pruebas/simular.mjs scripts/pruebas/busqueda.mjs [--zona]
// Con --zona también carga una ciudad nueva desde Overture (DuckDB) y la borra al final.
import { pathToFileURL } from "node:url";
import path from "node:path";

const src = (r) => import(pathToFileURL(path.resolve("src", r)).href);
const { sqlNeon: sql } = await src("db/index.ts");
const { buscarNegocio } = await src("features/datos-abiertos/busqueda.ts");
const { cargarZona } = await src("features/zonas/cargar.ts");

const ID = "user_prueba_busqueda_make_one";
const [org] = await sql`insert into make_one.organizations (name) values ('Prueba búsqueda') returning id`;
await sql`insert into make_one.memberships (organization_id, clerk_user_id, role) values (${org.id}, ${ID}, 'dueno')`;
globalThis.__clerkPrueba = { id: ID };
const TUXTLA = { lat: 16.7528, lng: -93.1167 };
let fallas = 0;
const ok = (c, m) => {
  if (!c) fallas++;
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
};
const mostrar = (r, n = 3) => r.candidatos.slice(0, n).map((c) => `${c.nombre} [${c.giro}] ${c.distanciaKm ?? "?"} km · ${c.fuente}`).join(" | ");

try {
  for (const q of ["Clinica medica veterinaria Dr. Mendoza", "veterinaria mendoza tuxtla", "Veterinaria Mendoza, Tuxtla Gutiérrez", "bioart"]) {
    const t = Date.now();
    const r = await buscarNegocio(q, TUXTLA);
    ok(r.candidatos.length > 0, `«${q}» (${Date.now() - t} ms): ${mostrar(r)}`);
  }
  const r1 = await buscarNegocio("Clinica medica veterinaria Dr. Mendoza", TUXTLA);
  ok(/mendoza/i.test(r1.candidatos[0]?.nombre ?? "") && r1.cubierta, "el primer resultado es la veterinaria Mendoza y la zona está cubierta");
  const r2 = await buscarNegocio("taller mecanico", TUXTLA);
  ok(r2.candidatos.length > 0 && r2.candidatos.every((c) => c.distanciaKm !== null && c.distanciaKm < 60), `giro genérico cerca del operador: ${mostrar(r2)}`);

  if (process.argv.includes("--zona")) {
    const t = Date.now();
    const r = await buscarNegocio("Pizza, Monterrey", TUXTLA);
    ok(r.centro.nombre && Math.abs(r.centro.lat - 25.67) < 0.3 && !r.cubierta, `«Pizza, Monterrey» ubica ${r.centro.nombre} (${r.centro.lat.toFixed(3)}, ${r.centro.lng.toFixed(3)}) y detecta que no tiene datos`);
    const medio = 0.12;
    const z = await cargarZona({ minLat: r.centro.lat - medio, maxLat: r.centro.lat + medio, minLng: r.centro.lng - medio, maxLng: r.centro.lng + medio }, "Prueba Monterrey");
    ok(z.lugares > 1000, `zona cargada desde Overture ${z.edicion}: ${z.lugares.toLocaleString("es-MX")} negocios en ${((Date.now() - t) / 1000).toFixed(1)} s`);
    const r3 = await buscarNegocio("Pizza", { lat: r.centro.lat, lng: r.centro.lng });
    ok(r3.cubierta && r3.candidatos.length > 0 && r3.candidatos[0].distanciaKm < 60, `después de cargar: ${mostrar(r3)}`);
    // Limpieza de la zona de prueba (sus lugares y su registro).
    await sql`delete from make_one.open_places where source = 'overture' and lat between ${r.centro.lat - medio} and ${r.centro.lat + medio} and lng between ${r.centro.lng - medio} and ${r.centro.lng + medio}`;
    await sql`delete from make_one.zones where name = 'Prueba Monterrey'`;
  }
} catch (e) {
  fallas++;
  console.log("FALLA inesperada:", e.stack ?? e.message);
} finally {
  await sql`delete from make_one.organizations where id = ${org.id}`;
}
console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
