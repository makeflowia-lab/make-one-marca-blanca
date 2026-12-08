// Requiere PGlite instalado aparte (npm i @electric-sql/pglite en otra carpeta) y PGLITE_DIR=<esa carpeta>/node_modules/@electric-sql/pglite.
// Uso: APP_RAIZ=$(pwd) PGLITE_DIR=... node --experimental-loader ./scripts/pruebas/pglite/simular-one.mjs scripts/pruebas/pglite/prueba-one.mjs
// Prueba de Make One (1-nov-2026): varias organizaciones, invitaciones, acceso abierto y descargas en Excel.
// Código real de src/ contra PGlite con las migraciones reales de drizzle/. Nada sale a la red.
// Uso: APP_RAIZ=<clon> node --experimental-loader ./simular-one.mjs prueba-one.mjs
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = process.env.APP_RAIZ;
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const requerir = createRequire(path.join(process.env.PGLITE_DIR, "package.json"));
const { PGlite } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite")).href);
const { pg_trgm } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite/contrib/pg_trgm")).href);

const pg = new PGlite({ extensions: { pg_trgm } });
globalThis.__pglite = pg;
for (const archivo of readdirSync(path.join(RAIZ, "drizzle")).filter((a) => a.endsWith(".sql")).sort()) {
  const texto = readFileSync(path.join(RAIZ, "drizzle", archivo), "utf8");
  for (const sentencia of texto.split("--> statement-breakpoint")) if (sentencia.trim()) await pg.exec(sentencia);
}

process.env.FUNDADOR_CORREO = "dueno@ejemplo.com";
process.env.CORREOS_DUENO = "dueno@ejemplo.com, socio@ejemplo.com";
process.env.DATABASE_URL = "postgres://simulada";
process.env.CREDENCIALES_LLAVE ??= Buffer.alloc(32, 7).toString("base64");
delete process.env.CORREOS_PERMITIDOS;

const src = (r) => import(pathToFileURL(path.join(RAIZ, "src", r)).href);
const sesionMod = await src("features/cuenta/sesion.ts");
const { hojasDe } = await src("features/descargas/datos.ts");
const { GET: descargar } = await src("app/api/descargas/route.ts");

let fallas = 0;
let n = 0;
const ok = (cond, texto) => {
  n++;
  if (cond) console.log("  ✔", texto);
  else {
    fallas++;
    console.log("  ✘", texto);
  }
};
const como = (id, correo, verificado = true, nombre = null) => {
  globalThis.__clerkPrueba = {
    id,
    firstName: nombre,
    lastName: null,
    primaryEmailAddress: { emailAddress: correo, verification: { status: verificado ? "verified" : "unverified" } },
  };
};
const q = async (t, p = []) => (await pg.query(t, p)).rows;
const sesion = () => sesionMod.obtenerSesion();

console.log("1) Tu Empresa y los correos del dueño");
como("u_mf", "dueno@ejemplo.com", true, "Make");
const sMf = await sesion();
ok(sMf?.rol === "dueno", "el dueño funda Tu Empresa como dueño");
const [orgMf] = await q("SELECT id, name FROM make_one.organizations");
ok(orgMf?.name === "Tu Empresa" && sMf.organizacionId === orgMf.id, "la organización se llama Tu Empresa");
como("u_rs", "socio@ejemplo.com");
const sRs = await sesion();
ok(sRs?.organizacionId === orgMf.id && sRs.rol === "dueno", "socio entra al equipo de Tu Empresa como dueño");

console.log("2) Candado: un correo cualquiera no funda ni entra");
como("u_cli", "cliente@empresa.mx", true, "Cliente");
ok((await sesion()) === null, "sin invitación ni permiso: sin acceso");
ok((await q("SELECT count(*)::int AS c FROM make_one.organizations"))[0].c === 1, "no se creó ninguna organización");
como("u_nover", "dueno@ejemplo.com".replace("dueno", "otro"), false);
ok((await sesion()) === null, "correo sin verificar: sin acceso");

console.log("3) Cliente autorizado funda SU organización");
process.env.CORREOS_PERMITIDOS = "cliente@empresa.mx, otro@empresa.mx";
como("u_cli", "cliente@empresa.mx", true, "Cliente");
const sCli = await sesion();
ok(sCli?.rol === "dueno" && sCli.organizacionId !== orgMf.id, "cliente queda como dueño de una organización propia");
const [orgCli] = await q("SELECT id, name FROM make_one.organizations WHERE id = $1", [sCli.organizacionId]);
ok(orgCli?.name === "Equipo de Cliente", "la organización nueva se llama «Equipo de Cliente»");
const sCli2 = await sesion();
ok(sCli2?.organizacionId === sCli.organizacionId, "volver a entrar no funda otra");
process.env.CORREOS_PERMITIDOS = "";
como("u_otro", "otro@empresa.mx");
ok((await sesion()) === null, "CORREOS_PERMITIDOS vacía = nadie funda (nunca abierto)");
process.env.CORREOS_PERMITIDOS = "cliente@empresa.mx";

console.log("4) Invitaciones: entra a la organización que lo invitó, no a «la primera»");
await q("INSERT INTO make_one.invitations (organization_id, email, role) VALUES ($1, 'op@empresa.mx', 'operador')", [orgCli.id]);
como("u_op", "op@empresa.mx");
const sOp = await sesion();
ok(sOp?.organizacionId === orgCli.id && sOp.rol === "operador", "invitado por el cliente: entra al equipo del cliente (no a Tu Empresa)");
const [invOp] = await q("SELECT accepted_at FROM make_one.invitations WHERE email = 'op@empresa.mx'");
ok(invOp.accepted_at !== null, "su invitación quedó aceptada");

await q("INSERT INTO make_one.invitations (organization_id, email, role) VALUES ($1, 'doble@empresa.mx', 'operador'), ($2, 'doble@empresa.mx', 'operador')", [orgMf.id, orgCli.id]);
como("u_doble", "doble@empresa.mx");
ok((await sesion()) === null, "invitado por dos equipos: no se elige por él");
const opciones = await sesionMod.invitacionesDeLaSesion();
ok(opciones.length === 2, "ve las dos invitaciones para elegir");
const ajena = (await q("SELECT id FROM make_one.invitations WHERE email = 'op@empresa.mx'"))[0].id;
await q("UPDATE make_one.invitations SET accepted_at = NULL WHERE id = $1", [ajena]);
ok((await sesionMod.elegirInvitacion(ajena)) === false, "no puede usar la invitación de otro correo");
await q("UPDATE make_one.invitations SET accepted_at = now() WHERE id = $1", [ajena]);
const deCliente = opciones.find((o) => o.organizacionId === orgCli.id);
ok((await sesionMod.elegirInvitacion(deCliente.id)) === true, "elige la del cliente");
const sDoble = await sesion();
ok(sDoble?.organizacionId === orgCli.id, "queda en el equipo que eligió");
const pendientes = await q("SELECT organization_id, accepted_at FROM make_one.invitations WHERE email = 'doble@empresa.mx' ORDER BY organization_id = $1 DESC", [orgCli.id]);
ok(pendientes[0].accepted_at !== null && pendientes[1].accepted_at === null, "solo la invitación elegida queda aceptada");

console.log("5) Acceso abierto: solo por el enlace de ESA organización y mientras esté abierto");
await q(`UPDATE make_one.organizations SET settings = settings || jsonb_build_object('accesoAbiertoHasta', (now() + interval '1 hour')::text) WHERE id = $1`, [orgCli.id]);
como("u_ab", "abierto@gmail.com");
ok((await sesion()) === null, "sin el enlace no entra a ninguna organización");
ok((await sesionMod.unirseConAccesoAbierto(orgMf.id)) === false, "el enlace de Tu Empresa (cerrado) no sirve");
ok((await sesionMod.unirseConAccesoAbierto(orgCli.id)) === true, "con el enlace del cliente entra");
const sAb = await sesion();
ok(sAb?.organizacionId === orgCli.id && sAb.accesoAbierto && sAb.rol === "operador", "entra como operador del cliente, marcado como acceso abierto");
await q(`UPDATE make_one.organizations SET settings = settings || jsonb_build_object('accesoAbiertoHasta', (now() - interval '1 minute')::text) WHERE id = $1`, [orgCli.id]);
ok((await sesion()) === null, "al vencer el acceso abierto sale del equipo");

console.log("6) Descargas en Excel: solo los datos de la organización de la sesión");
const negocio = async (org, nombre) =>
  (await q("INSERT INTO make_one.businesses (organization_id, name, city) VALUES ($1, $2, 'Tuxtla') RETURNING id", [org, nombre]))[0].id;
const diag = async (org, neg, consulta) =>
  (await q("INSERT INTO make_one.diagnoses (organization_id, business_id, customer_query) VALUES ($1, $2, $3) RETURNING id", [org, neg, consulta]))[0].id;
const dMf = await diag(orgMf.id, await negocio(orgMf.id, "Dental Tu Empresa"), "dentista");
const dCli = await diag(orgCli.id, await negocio(orgCli.id, "Clínica del Cliente"), "=HYPERLINK(\"x\")");
await q("INSERT INTO make_one.conversations (diagnosis_id, notes, next_step) VALUES ($1, 'nota secreta de Tu Empresa', 'llamar'), ($2, 'nota del cliente', 'visitar')", [dMf, dCli]);
await q("INSERT INTO make_one.api_usage (organization_id, service, sku, day, calls, estimated_cost_usd) VALUES ($1, 'google', 'places', '2026-11-01', 3, 0.1)", [orgCli.id]);
await q("INSERT INTO make_one.provider_credentials (organization_id, provider, secret_ciphertext) VALUES ($1, 'google_places', 'CIFRADO-SECRETO')", [orgCli.id]);

const hojas = await hojasDe(orgCli.id, "todo");
const plano = JSON.stringify(hojas);
ok(hojas.map((h) => h.hoja).join("|") === "Expedientes|Conversación|Hallazgos|Competencia|Análisis SEO|Costos|Equipo|Invitaciones|Llaves de proveedores", "«todo» trae las 9 hojas");
ok(plano.includes("Clínica del Cliente") && plano.includes("nota del cliente"), "trae los expedientes y notas del cliente");
ok(!plano.includes("Dental Tu Empresa") && !plano.includes("nota secreta de Tu Empresa"), "no trae nada de Tu Empresa");
ok(!plano.includes("CIFRADO-SECRETO"), "las llaves de proveedores no salen");
ok(hojas.find((h) => h.hoja === "Equipo").filas.length === 3, "equipo del cliente: cliente, op y doble");

como("u_cli", "cliente@empresa.mx", true, "Cliente");
const res = await descargar(new Request("https://diagnostico.tu-dominio.com/api/descargas?seccion=todo"));
ok(res.status === 200 && res.headers.get("content-type").includes("spreadsheetml"), "GET /api/descargas responde un .xlsx");
const ExcelJS = (await import(pathToFileURL(createRequire(path.join(RAIZ, "package.json")).resolve("exceljs")).href)).default;
const wb = new ExcelJS.Workbook();
await wb.xlsx.load(Buffer.from(await res.arrayBuffer()));
const exp = wb.getWorksheet("Expedientes");
const valores = [];
exp.eachRow((fila) => valores.push(fila.values));
ok(JSON.stringify(valores).includes("Clínica del Cliente"), "el archivo trae el expediente del cliente");
const celda = exp.getRow(3).getCell(6);
ok(typeof celda.value === "string" && celda.formula === undefined, "un texto que empieza con = queda como texto, no como fórmula");
ok((await descargar(new Request("https://x/api/descargas?seccion=nada"))).status === 400, "sección desconocida: 400");
como("u_ext", "extrano@gmail.com");
ok((await descargar(new Request("https://x/api/descargas?seccion=todo"))).status === 403, "sin equipo: 403");

console.log("7) Zonas: solo Tu Empresa borra datos compartidos");
como("u_cli", "cliente@empresa.mx", true, "Cliente");
let negado = false;
try {
  await sesionMod.exigirDuenoDeLaPlataforma();
} catch {
  negado = true;
}
ok(negado, "el dueño de otra organización no puede borrar zonas");
como("u_mf", "dueno@ejemplo.com", true, "Make");
ok((await sesionMod.exigirDuenoDeLaPlataforma()).organizacionId === orgMf.id, "el dueño sí puede");

console.log(`\n${n - fallas}/${n} correctas`);
process.exit(fallas ? 1 : 0);
