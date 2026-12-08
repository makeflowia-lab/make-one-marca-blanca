// Prueba del análisis SEO con un sitio real (código real; Clerk y Next simulados). Borra lo de prueba.
//   node --env-file=.env.local --experimental-loader ./scripts/pruebas/simular.mjs scripts/pruebas/seo.mjs [dominio] ["búsqueda"]
import { pathToFileURL } from "node:url";
import path from "node:path";

const src = (r) => import(pathToFileURL(path.resolve("src", r)).href);
const { sqlNeon: sql } = await src("db/index.ts");
const { analizarSeo } = await src("features/seo/motor.ts");

const dominio = process.argv[2] ?? "www.bioart.mx";
const busqueda = process.argv[3] ?? "dentista en Tuxtla";
const [org] = await sql`insert into make_one.organizations (name) values ('Prueba SEO') returning id`;
let fallas = 0;
const ok = (c, m) => {
  if (!c) fallas++;
  console.log(`${c ? "OK   " : "FALLA"} ${m}`);
};
try {
  const [a] = await sql`insert into make_one.seo_audits (organization_id, url, keyword) values (${org.id}, ${"https://" + dominio}, ${busqueda}) returning id`;
  const t = Date.now();
  await analizarSeo(org.id, a.id);
  const [r] = await sql`select status, error, result from make_one.seo_audits where id = ${a.id}`;
  ok(r.status === "listo", `análisis ${r.status} en ${((Date.now() - t) / 1000).toFixed(1)} s${r.error ? ` (${r.error})` : ""}`);
  const res = r.result;
  ok(res.paginas?.length >= 1, `${res.paginas?.length} páginas revisadas; mapa del sitio: ${res.sitemap?.url ?? "no"} (${res.sitemap?.urls}); enlaces revisados ${res.enlacesRevisados}, rotos ${res.rotos?.length}`);
  const cuenta = (e) => res.revisiones.filter((x) => x.estado === e).length;
  ok(res.revisiones.length >= 18, `${res.revisiones.length} revisiones: ${cuenta("bien")} bien · ${cuenta("mejorar")} mejorar · ${cuenta("falta")} faltan · ${cuenta("sin_medir")} sin medir`);
  for (const x of res.revisiones) console.log(`   ${x.estado.padEnd(9)} ${x.codigo.padEnd(11)} ${x.nombre} — ${x.evidencia.slice(0, 110)}`);
  ok(res.revisiones.every((x) => x.porQue && x.accion && x.quien), "cada revisión trae por qué importa, acción y quién");

  // Un dominio muerto termina en error explicado, no en un análisis vacío.
  const [b] = await sql`insert into make_one.seo_audits (organization_id, url) values (${org.id}, 'http://www.veterinariamendoza.com/') returning id`;
  await analizarSeo(org.id, b.id);
  const [rb] = await sql`select status, error from make_one.seo_audits where id = ${b.id}`;
  ok(rb.status === "error" && /dominio/.test(rb.error ?? ""), `sitio caído: ${rb.status} · ${rb.error}`);
} catch (e) {
  fallas++;
  console.log("FALLA inesperada:", e.stack ?? e.message);
} finally {
  await sql`delete from make_one.organizations where id = ${org.id}`;
}
console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
