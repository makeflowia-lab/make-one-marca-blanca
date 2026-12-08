// Prueba del motor de análisis con un consultorio real de Tuxtla (datos abiertos + su sitio web).
// Crea una organización de prueba, analiza, aprueba y publica. Con --limpiar borra todo lo de prueba.
//   node --env-file=.env.local --experimental-loader ./scripts/pruebas/simular.mjs scripts/pruebas/analisis.mjs [dominio] [--limpiar]
import { pathToFileURL } from "node:url";
import path from "node:path";

const src = (r) => import(pathToFileURL(path.resolve("src", r)).href);
const { sqlNeon: sql } = await src("db/index.ts");
const ID_PRUEBA = "user_prueba_analisis_make_one";

if (process.argv.includes("--limpiar")) {
  await sql`delete from make_one.organizations where id in (select organization_id from make_one.memberships where clerk_user_id = ${ID_PRUEBA})`;
  await sql`select setval(pg_get_serial_sequence('make_one.diagnoses', 'folio'), coalesce((select max(folio) from make_one.diagnoses), 0) + 1, false)`;
  console.log("Datos de prueba borrados.");
  process.exit(0);
}

const { crearDiagnostico } = await src("features/diagnosticos/acciones.ts");
const { analizar } = await src("features/analisis/motor.ts");
const { revisarHallazgo, publicarInforme } = await src("features/diagnosticos/revision.ts");
const { cargarExpediente } = await src("features/diagnosticos/expediente.ts");

const dominio = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "filibertocirujanodentista.com";
const [lugar] = await sql`select id, name, website, source, familia from make_one.open_places where website ilike ${"%" + dominio + "%"} order by (source = 'denue') desc limit 1`;
const { nombresDe } = await src("features/giros/familias.ts");
if (!lugar) throw new Error(`No hay un lugar con sitio ${dominio}`);
console.log("Negocio:", lugar.name, lugar.website, lugar.source);

const [org] = await sql`insert into make_one.organizations (name) values ('Prueba análisis') returning id`;
await sql`insert into make_one.memberships (organization_id, clerk_user_id, role, name, email) values (${org.id}, ${ID_PRUEBA}, 'dueno', 'Prueba', 'prueba@example.com')`;
globalThis.__clerkPrueba = { id: ID_PRUEBA, primaryEmailAddress: null };

const f = new FormData();
f.append("lugarId", lugar.id);
f.append("sitioWeb", "");
f.append("busqueda", nombresDe(lugar.familia).busquedas[0] ?? "negocio");
f.append("radio", "3000");
let id;
try {
  await crearDiagnostico(null, f);
} catch (e) {
  id = e.redirigeA?.split("/").pop()?.split("?")[0];
}
console.log("Expediente:", id);

const t0 = Date.now();
await analizar(org.id, id);
console.log(`Análisis en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

let e = await cargarExpediente({ organizacionId: org.id, id });
for (const p of e.d.analysis.log) console.log(`  ${p.estado.padEnd(8)} ${p.paso}${p.detalle ? " · " + p.detalle : ""}`);
console.log("Conteo DENUE a 3 km:", e.d.analysis.conteoRadio, "·", (e.d.analysis.ediciones ?? []).join(" · "));
console.log("Grupo:");
for (const c of e.competidores) console.log(`  ${c.letra} ${c.name} · ${c.website} · ${c.distanceM} m`);
console.log("Matriz:", e.comparacion ? `${e.comparacion.ventajas} ventajas · ${e.comparacion.brechas} brechas · ${e.comparacion.iguales} iguales · ${e.comparacion.conSitio} sitios leídos` : "sin matriz");
for (const fila of e.comparacion?.filas ?? []) console.log(`  ${fila.factor.padEnd(34)} ${fila.celdas.map((c) => c.texto).join(" | ")}${fila.marca ? "  [" + fila.marca + "]" : ""}`);
console.log("Hallazgos:");
for (const h of [...e.oportunidades, ...e.fortalezas]) console.log(`  ${h.tipo === "oportunidad" ? "OP" : "F "} ${h.code.padEnd(10)} ${h.partes.hallazgo}\n      evidencia: ${h.partes.evidencia}`);

for (const h of [...e.oportunidades, ...e.fortalezas]) {
  const fd = new FormData();
  fd.append("hallazgoId", h.id);
  fd.append("accion", "aprobar");
  await revisarHallazgo(fd);
}
const fp = new FormData();
fp.append("diagnosticoId", id);
console.log("Publicar:", await publicarInforme(null, fp));
e = await cargarExpediente({ organizacionId: org.id, id });
console.log("TOKEN", e.d.shareToken, "ID", id);
