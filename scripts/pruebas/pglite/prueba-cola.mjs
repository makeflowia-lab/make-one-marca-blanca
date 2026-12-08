// Prueba de la cola de trabajos de Make One (1-nov-2026): enSegundoPlano, iniciarAnalisis, la ruta /api/interno/trabajo
// y el consumidor cloudflare/cola.mjs, todo con el código real contra PGlite. Nada sale a la red.
// Uso: APP_RAIZ=<clon> PGLITE_DIR=<pglite> node --experimental-loader ./simular-one.mjs prueba-cola.mjs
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
process.env.LLAVE_CIFRADO = Buffer.alloc(32, 9).toString("base64");
// Sin red: cualquier fetch falla (el análisis lo anota como paso con error u omitido).
globalThis.fetch = async (u) => {
  throw new Error(`sin red en la prueba (${String(u).slice(0, 60)})`);
};

let fallas = 0;
let n = 0;
const ok = (cond, texto) => {
  n++;
  console.log(cond ? "  ✔" : "  ✘", texto);
  if (!cond) fallas++;
};
const q = async (t, p = []) => (await pg.query(t, p)).rows;
const src = (r) => import(pathToFileURL(path.join(RAIZ, "src", r)).href);

const cola = await import(pathToFileURL(path.join(RAIZ, "cloudflare/cola.mjs")).href);
const { firmar } = await src("features/trabajos/firma.ts");
const { enSegundoPlano } = await src("features/trabajos/cola.ts");
const { iniciarAnalisis } = await src("features/analisis/iniciar.ts");
const { POST } = await src("app/api/interno/trabajo/route.ts");

const [{ id: org }] = await q("INSERT INTO make_one.organizations (name) VALUES ('Prueba') RETURNING id");
const [{ id: neg }] = await q("INSERT INTO make_one.businesses (organization_id, name, city, vertical, lat, lng) VALUES ($1, 'Consultorio X', 'Tuxtla', 'consultorio', 16.75, -93.11) RETURNING id", [org]);
const [{ id: diag }] = await q("INSERT INTO make_one.diagnoses (organization_id, business_id, customer_query) VALUES ($1, $2, 'dentista') RETURNING id", [org, neg]);

console.log("1) La firma es la misma en la app y en el consumidor");
const muestra = JSON.stringify({ a: 1, b: "ñ" });
ok((await cola.firmar(muestra, process.env.LLAVE_CIFRADO)) === (await firmar(muestra, process.env.LLAVE_CIFRADO)), "cloudflare/cola.mjs y src/features/trabajos/firma.ts firman igual");

console.log("2) Sin Cloudflare (Vercel, local): after() como antes");
globalThis.__cola = undefined;
globalThis.__despues = [];
let corrio = 0;
await enSegundoPlano({ tipo: "seo", organizacionId: org, auditoriaId: diag }, async () => void corrio++);
ok(globalThis.__despues.length === 1, "registró un after()");
await globalThis.__despues[0]();
ok(corrio === 1, "el after() corre el trabajo");

console.log("3) En Cloudflare: va a la cola, sin after()");
const enviados = [];
globalThis.__cola = { send: async (m) => void enviados.push(m) };
globalThis.__despues = [];
await iniciarAnalisis(org, diag);
ok(enviados.length === 1 && enviados[0].tipo === "analisis" && enviados[0].diagnosticoId === diag && enviados[0].organizacionId === org, "mandó {tipo: analisis, organización, expediente}");
ok(typeof enviados[0].emitido === "number" && Math.abs(Date.now() - enviados[0].emitido) < 5000, "con la hora de emisión");
ok(globalThis.__despues.length === 0, "no usó after()");
const [{ a }] = await q("SELECT analysis AS a FROM make_one.diagnoses WHERE id = $1", [diag]);
ok(Boolean(a?.iniciado) && !a?.terminado, "la bitácora quedó como «en curso» para la pantalla");

console.log("4) Si la cola falla, corre con after()");
globalThis.__cola = { send: async () => { throw new Error("cola caída"); } };
globalThis.__despues = [];
await enSegundoPlano({ tipo: "seo", organizacionId: org, auditoriaId: diag }, async () => {});
ok(globalThis.__despues.length === 1, "cayó a after()");

console.log("5) La ruta interna solo actúa con firma");
const pedir = async (cuerpo, firma) => {
  const r = await POST(new Request("https://diagnostico.tu-dominio.com/api/interno/trabajo", { method: "POST", headers: firma ? { "x-make-one-firma": firma } : {}, body: cuerpo }));
  return { status: r.status, json: await r.json() };
};
const cuerpoBueno = JSON.stringify({ tipo: "analisis", organizacionId: org, diagnosticoId: "00000000-0000-4000-8000-000000000000", emitido: Date.now() });
ok((await pedir(cuerpoBueno, null)).status === 401, "sin firma: 401");
ok((await pedir(cuerpoBueno, "0".repeat(64))).status === 401, "firma falsa: 401");
ok((await pedir(cuerpoBueno, await firmar(cuerpoBueno, "otra-llave"))).status === 401, "firmado con otra llave: 401");
const alterado = cuerpoBueno.replace(org, "11111111-1111-4111-8111-111111111111");
ok((await pedir(alterado, await firmar(cuerpoBueno, process.env.LLAVE_CIFRADO))).status === 401, "cuerpo cambiado después de firmar: 401");
const malo = JSON.stringify({ tipo: "borrar", organizacionId: org, emitido: Date.now() });
ok((await pedir(malo, await firmar(malo, process.env.LLAVE_CIFRADO))).status === 400, "tipo desconocido: 400");
const viejo = JSON.stringify({ tipo: "analisis", organizacionId: org, diagnosticoId: diag, emitido: Date.now() - 2 * 3600_000 });
ok((await pedir(viejo, await firmar(viejo, process.env.LLAVE_CIFRADO))).status === 410, "mensaje de hace 2 horas: 410");
const r404 = await pedir(cuerpoBueno, await firmar(cuerpoBueno, process.env.LLAVE_CIFRADO));
ok(r404.status === 200 && r404.json.ok === false && /no encontrado/i.test(r404.json.error), `expediente inexistente: 200 sin reintento («${r404.json.error}»)`);

console.log("6) El consumidor: firma, llama a la ruta por WORKER_SELF_REFERENCE y confirma");
const llamadas = [];
const env = {
  LLAVE_CIFRADO: process.env.LLAVE_CIFRADO,
  URL_APP: "https://diagnostico.tu-dominio.com/",
  WORKER_SELF_REFERENCE: { fetch: async (url, init) => (llamadas.push(url), POST(new Request(url, init))) },
};
const mensaje = (cuerpo) => {
  const m = { body: cuerpo, acks: 0, retries: 0 };
  m.ack = () => m.acks++;
  m.retry = () => m.retries++;
  return m;
};
const m1 = mensaje(enviados[0]);
await cola.procesarLote({ messages: [m1] }, env);
ok(llamadas[0] === "https://diagnostico.tu-dominio.com/api/interno/trabajo", "llamó a /api/interno/trabajo");
ok(m1.acks === 1 && m1.retries === 0, "confirmó el mensaje");
const [{ a: fin }] = await q("SELECT analysis AS a FROM make_one.diagnoses WHERE id = $1", [diag]);
ok(Boolean(fin?.terminado) && Array.isArray(fin?.log) && fin.log.length > 0, `el análisis corrió completo por la cola (${fin?.log?.length ?? 0} pasos, terminado)`);
console.log("   pasos:", (fin?.log ?? []).map((p) => `${p.paso} [${p.estado}]`).join(" · "));
const m2 = mensaje(enviados[0]);
await cola.procesarLote({ messages: [m2] }, { ...env, WORKER_SELF_REFERENCE: { fetch: async () => { throw new Error("sin respuesta"); } } });
ok(m2.retries === 1 && m2.acks === 0, "sin respuesta de la app: se reintenta");
const m3 = mensaje(enviados[0]);
await cola.procesarLote({ messages: [m3] }, { ...env, LLAVE_CIFRADO: "otra" });
ok(m3.acks === 1, "firma rechazada (401): se confirma y no se repite en bucle");

console.log(`\n${n - fallas}/${n} correctas`);
process.exit(fallas ? 1 : 0);
