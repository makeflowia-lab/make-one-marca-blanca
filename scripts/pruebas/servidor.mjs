// Prueba de integración del servidor: código real de src/ contra una base Neon, con Clerk y Next
// simulados por simular.mjs. Todo lo que crea lo borra al final.
//   PRUEBA_DATABASE_URL=<rama desechable de Neon> npm run prueba:servidor
import { pathToFileURL } from "node:url";
import path from "node:path";

// Candado (auditoría de seguridad, 22-oct-2026): mientras corre, esta prueba crea una organización y
// le ABRE EL ACCESO SIN INVITACIÓN (cualquier cuenta de Google entraría como operador). El
// DATABASE_URL de .env.local es la base de PRODUCCIÓN, así que no corre ahí: se le da una rama
// desechable de Neon en PRUEBA_DATABASE_URL. Contra la base de .env.local (o una con el mismo
// endpoint) solo corre con PRUEBA_EN_PRODUCCION=si, a propósito.
{
  const endpoint = (u) => {
    try {
      return new URL(u).hostname.split(".")[0].replace(/-pooler$/, "");
    } catch {
      return null;
    }
  };
  const deEnv = process.env.DATABASE_URL;
  const dePrueba = process.env.PRUEBA_DATABASE_URL;
  const mismaQueEnv = !dePrueba || endpoint(dePrueba) === endpoint(deEnv);
  if (mismaQueEnv && process.env.PRUEBA_EN_PRODUCCION !== "si") {
    console.error(
      "No se corre: apuntaría a la base de .env.local, que es la de producción (la prueba abre el acceso sin invitación mientras corre).\n" +
        "Crea una rama desechable en Neon y pásala en PRUEBA_DATABASE_URL. Solo si de verdad quieres correrla en esa base: PRUEBA_EN_PRODUCCION=si.",
    );
    process.exit(2);
  }
  if (dePrueba) process.env.DATABASE_URL = dePrueba;
}

const src = (r) => import(pathToFileURL(path.resolve("src", r)).href);
const { sqlNeon: sql } = await src("db/index.ts");
const { obtenerSesion } = await src("features/cuenta/sesion.ts");
const { guardarProveedor, quitarProveedor } = await src("features/proveedores/acciones.ts");
const { leerCredencial, llavePublica, estadoProveedores } = await src("features/proveedores/servicio.ts");
const { crearDiagnostico } = await src("features/diagnosticos/acciones.ts");
const { buscarNegocio, comprobarSitioWeb } = await src("features/datos-abiertos/busqueda.ts");
const { eliminarExpediente } = await src("features/diagnosticos/revision.ts");
const { listarExpedientes, contarPorEstado, obtenerExpediente } = await src("features/diagnosticos/servicio.ts");
const { requisitosAnalisis } = await src("features/diagnosticos/requisitos.ts");
const { registrarUso } = await src("features/costos/uso.ts");
const { usoDelMes } = await src("features/costos/servicio.ts");
const { estadoPresupuestoMapa } = await src("features/mapa/presupuesto.ts");
const { guardarPresupuestoMapa } = await src("features/mapa/acciones.ts");
const { POST: reportarTiles } = await src("app/api/mapa/uso/route.ts");
const { crearContadorTiles } = await src("features/mapa/contador.ts");
const { invitar, cancelarInvitacion, quitarMiembro } = await src("features/cuenta/equipo.ts");
const { comparar, evaluar, plazo } = await src("features/analisis/reglas.ts");
const { esSitioPropio } = await src("features/analisis/grupo.ts");
const { POST: pedirSeo } = await src("app/api/seo/route.ts");
const { eliminarSeo } = await src("features/seo/acciones.ts");
const { revisarSeo } = await src("features/seo/reglas.ts");
const { POST: enviarPdf } = await src("app/api/diagnosticos/[id]/enviar/route.ts");
const { POST: pedirAnalisis } = await src("app/api/diagnosticos/[id]/analizar/route.ts");
const { espacioPrevistoMb, TOPE_CON_ZONA_MB } = await src("features/zonas/cargar.ts");
const { analizarNegocioCercano, cambiarRadioAnalisis } = await src("features/diagnosticos/entorno.ts");
const { negociosDelEntorno } = await src("features/mapa/entorno.ts");
const { mapaEstatico, urlTesela, medidaEtiqueta, PANTALLA, IMPRESION } = await src("features/mapa/teselas.ts");

let fallas = 0;
const ok = (cond, msg) => {
  if (!cond) fallas++;
  console.log(`${cond ? "OK   " : "FALLA"} ${msg}`);
};
const form = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) f.append(k, v);
  return f;
};
const usuario = (id, correo, verificado = true) => ({
  id,
  firstName: "Prueba",
  lastName: "Servidor",
  primaryEmailAddress: correo ? { emailAddress: correo, verification: { status: verificado ? "verified" : "unverified" } } : null,
});

const ID_PRUEBA = "user_prueba_servidor_make_one";
const fetchReal = globalThis.fetch;
const [{ n: orgsIniciales }] = await sql`select count(*)::int n from make_one.organizations`;
let orgPrueba = null;

// Limpieza: corre siempre (al terminar, con un error o con Ctrl+C) y una sola vez. Lo primero es cerrar
// el acceso abierto de la organización de prueba, cada paso por separado para que una falla no
// impida los demás. Por nombre también cierra el de una «Prueba servidor» que dejara una corrida
// anterior interrumpida (cerrar el acceso no borra nada).
let limpiando = null;
function limpiar() {
  limpiando ??= (async () => {
    globalThis.fetch = fetchReal;
    const paso = (texto, consulta) => Promise.resolve(consulta).catch((e) => console.log(`FALLA al limpiar (${texto}): ${e.message}`));
    await paso(
      "cerrar el acceso abierto",
      sql`update make_one.organizations set settings = settings - 'accesoAbiertoHasta' where id = ${orgPrueba} or name = 'Prueba servidor'`,
    );
    if (orgPrueba) await paso("borrar la organización de prueba", sql`delete from make_one.organizations where id = ${orgPrueba}`);
    // Con el acceso abierto, una cuenta de prueba que entrara fuera de la organización de prueba quedaría en la real.
    await paso(
      "quitar las cuentas de prueba",
      sql`delete from make_one.memberships where clerk_user_id in ('user_prueba_operador_make_one', 'user_prueba_abierto_make_one', 'user_prueba_ajeno_make_one', 'user_prueba_invitada_make_one')`,
    );
    // Los folios de prueba no se gastan: la secuencia vuelve al siguiente de los expedientes reales.
    await paso("regresar los folios", sql`select setval(pg_get_serial_sequence('make_one.diagnoses', 'folio'), coalesce((select max(folio) from make_one.diagnoses), 0) + 1, false)`);
    const [q] = (await paso(
      "contar lo que quedó",
      sql`select (select count(*) from make_one.organizations)::int orgs, (select count(*) from make_one.memberships where clerk_user_id = ${ID_PRUEBA})::int miembros,
          (select count(*) from make_one.organizations where (settings->>'accesoAbiertoHasta') is not null)::int abiertas`,
    )) ?? [];
    console.log(`limpieza: organizaciones ${q?.orgs} (antes ${orgsIniciales}), miembro de prueba ${q?.miembros}, organizaciones con acceso abierto ${q?.abiertas}`);
  })();
  return limpiando;
}
for (const senal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.once(senal, async () => {
    console.log(`\n${senal}: se limpia antes de salir…`);
    await limpiar();
    process.exit(130);
  });
}

try {
  // 1) Fundación (solo si la base está vacía: nunca se toca una organización real).
  if (orgsIniciales === 0) {
    globalThis.__clerkPrueba = usuario(ID_PRUEBA, "otra-persona@example.com");
    ok((await obtenerSesion()) === null, "un correo distinto de FUNDADOR_CORREO no funda");
    globalThis.__clerkPrueba = usuario(ID_PRUEBA, process.env.FUNDADOR_CORREO, false);
    ok((await obtenerSesion()) === null, "el correo del fundador sin verificar no funda");
    const [{ n }] = await sql`select count(*)::int n from make_one.organizations`;
    ok(n === 0, "sigue sin organizaciones");
    globalThis.__clerkPrueba = usuario(ID_PRUEBA, process.env.FUNDADOR_CORREO.toUpperCase());
    const [a, b] = await Promise.all([obtenerSesion(), obtenerSesion()]);
    const [{ n: n2 }] = await sql`select count(*)::int n from make_one.organizations`;
    ok(a?.rol === "dueno" && b?.organizacionId === a?.organizacionId && n2 === 1, "el fundador verificado funda una sola organización aunque entre dos veces a la vez");
    orgPrueba = a.organizacionId;
    const sembrada = await leerCredencial(orgPrueba, "carto_basemaps");
    ok(!process.env.CARTO_API_KEY || sembrada?.apiKey === process.env.CARTO_API_KEY, "al fundar, la llave de CARTO de .env.local queda guardada y cifrada");
    await sql`delete from make_one.provider_credentials where organization_id = ${orgPrueba}`;
  } else {
    console.log("(se omite la fundación: ya existe una organización real)");
    const [o] = await sql`insert into make_one.organizations (name) values ('Prueba servidor') returning id`;
    orgPrueba = o.id;
    await sql`insert into make_one.memberships (organization_id, clerk_user_id, role) values (${orgPrueba}, ${ID_PRUEBA}, 'dueno')`;
    globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  }
  const sesion = await obtenerSesion();

  // 2) Proveedores.
  let r = await guardarProveedor(null, form({ proveedor: "carto_basemaps", apiKey: "  clave-falsa-de-prueba-abcd  " }));
  ok(r?.ok && r.mensaje === "Guardada y cifrada.", `CARTO se guarda: ${r?.mensaje}`);
  const [fila] = await sql`select secret_ciphertext, hints from make_one.provider_credentials where organization_id = ${orgPrueba} and provider = 'carto_basemaps'`;
  ok(fila.secret_ciphertext.startsWith("v1:") && !fila.secret_ciphertext.includes("clave-falsa"), "en la base va cifrada");
  ok(fila.hints.apiKey === "••••abcd", `la pista es ${fila.hints.apiKey}`);
  ok((await leerCredencial(orgPrueba, "carto_basemaps"))?.apiKey === "clave-falsa-de-prueba-abcd", "se descifra igual y sin espacios");
  ok((await llavePublica(orgPrueba, "carto_basemaps")) === "clave-falsa-de-prueba-abcd", "CARTO se puede mandar al navegador");
  let negada = false;
  try {
    await llavePublica(orgPrueba, "modelo_lenguaje");
  } catch {
    negada = true;
  }
  ok(negada, "una llave de servidor nunca sale como pública");

  r = await guardarProveedor(null, form({ proveedor: "modelo_lenguaje", pasarela: "openrouter", apiKey: "" }));
  ok(r && !r.ok && r.mensaje === "Falta API key.", `sin llave no guarda: ${r?.mensaje}`);
  r = await guardarProveedor(null, form({ proveedor: "modelo_lenguaje", pasarela: "otra", apiKey: "sk-1" }));
  ok(r && !r.ok && r.mensaje.includes("opción no válida"), `pasarela inventada se rechaza: ${r?.mensaje}`);
  await guardarProveedor(null, form({ proveedor: "modelo_lenguaje", pasarela: "openrouter", apiKey: "sk-or-secreta-9999", modelo: "openai/gpt-4.1-mini" }));
  await guardarProveedor(null, form({ proveedor: "modelo_lenguaje", pasarela: "vercel", apiKey: "", modelo: "google/gemini-3.1-flash-lite" }));
  const llm = await leerCredencial(orgPrueba, "modelo_lenguaje");
  ok(llm.apiKey === "sk-or-secreta-9999" && llm.pasarela === "vercel", "cambiar la pasarela sin repegar la llave conserva la llave");

  // Cloudflare con fetch simulado (solo api.cloudflare.com; Neon también usa fetch y pasa directo).
  const simularCloudflare = (responder) => {
    globalThis.fetch = (url, init) => (String(url).startsWith("https://api.cloudflare.com/") ? responder(String(url)) : fetchReal(url, init));
  };
  simularCloudflare(async () => new Response(JSON.stringify({ success: false }), { status: 401 }));
  r = await guardarProveedor(null, form({ proveedor: "cloudflare_browser_run", accountId: "cuenta", apiToken: "malo" }));
  ok(r && !r.ok && r.mensaje.includes("no reconoce"), `token malo: ${r?.mensaje}`);
  simularCloudflare(async (url) =>
    url.includes("/accounts/")
      ? new Response(JSON.stringify({ success: true, result: { status: "active" } }))
      : new Response(JSON.stringify({ success: false }), { status: 401 }),
  );
  r = await guardarProveedor(null, form({ proveedor: "cloudflare_browser_run", accountId: "cuenta", apiToken: "bueno" }));
  ok(r?.ok && r.mensaje.includes("Token activo"), `token de cuenta válido: ${r?.mensaje}`);
  globalThis.fetch = fetchReal;
  const estados = await estadoProveedores(orgPrueba);
  const cf = estados.find((e) => e.id === "cloudflare_browser_run");
  ok(cf.ultimaPrueba?.ok === true && !JSON.stringify(estados).includes("bueno"), "el estado muestra la prueba y ningún secreto");

  await quitarProveedor(form({ proveedor: "cloudflare_browser_run" }));
  ok((await leerCredencial(orgPrueba, "cloudflare_browser_run")) === null, "quitar una llave la borra");

  // Un operador no puede tocar proveedores.
  await sql`update make_one.memberships set role = 'operador' where clerk_user_id = ${ID_PRUEBA}`;
  let rechazado = false;
  try {
    await guardarProveedor(null, form({ proveedor: "carto_basemaps", apiKey: "x" }));
  } catch {
    rechazado = true;
  }
  ok(rechazado, "un operador no puede guardar llaves");
  await sql`update make_one.memberships set role = 'dueno' where clerk_user_id = ${ID_PRUEBA}`;

  // 3) Diagnósticos.
  let destino = null;
  try {
    await crearDiagnostico(null, form({ giro: "dental", nombre: "Clínica de Prueba", ciudad: "Tuxtla Gutiérrez", sitioWeb: "ejemplo.mx", busqueda: "dentista en Tuxtla", radio: "3000" }));
  } catch (e) {
    destino = e.redirigeA;
  }
  const id = destino?.split("/").pop()?.split("?")[0];
  ok(/^\/expedientes\/[0-9a-f-]{36}\?pestana=resumen$/.test(destino ?? ""), `crear a mano redirige al expediente: ${destino}`);
  const exp = await obtenerExpediente(orgPrueba, id);
  ok(exp?.negocio.website === "https://ejemplo.mx" && exp.diagnostico.status === "borrador" && exp.diagnostico.radiusM === 3000, "expediente guardado con sitio normalizado, borrador, 3 km");
  ok(exp.diagnostico.folio >= 1, `folio DX-${String(exp.diagnostico.folio).padStart(4, "0")}`);

  r = await crearDiagnostico(null, form({ giro: "dental", nombre: "X", ciudad: "", sitioWeb: "", busqueda: "dentista", radio: "3000" }));
  ok(r?.error === "Escribe el nombre del negocio.", `nombre corto: ${r?.error}`);
  r = await crearDiagnostico(null, form({ giro: "dental", nombre: "Clínica", ciudad: "", sitioWeb: "no es un sitio", busqueda: "dentista", radio: "3000" }));
  ok(r?.error === "El sitio web no parece una dirección válida.", `sitio inválido: ${r?.error}`);
  r = await crearDiagnostico(null, form({ giro: "dental", nombre: "Clínica", ciudad: "", sitioWeb: "", busqueda: "dentista", radio: "5000" }));
  ok(Boolean(r?.error), `radio fuera de catálogo: ${r?.error}`);

  // Desde datos abiertos: buscar por nombre y ciudad, sin acentos ni mayúsculas.
  const [{ n: lugares }] = await sql`select count(*)::int n from make_one.open_places`;
  if (lugares > 0) {
    const TUXTLA = { lat: 16.7528, lng: -93.1167 };
    const encontrados = (await buscarNegocio("odontologia, tuxtla", TUXTLA)).candidatos;
    ok(encontrados.length > 0 && encontrados[0].distanciaKm < 25, `buscar "odontologia, tuxtla" da ${encontrados.length} candidatos; el primero a ${encontrados[0]?.distanciaKm} km`);
    ok((await buscarNegocio("xx", TUXTLA)).candidatos.length === 0, "una búsqueda de menos de 3 letras no consulta");
    const elegido = encontrados[0];
    destino = null;
    try {
      await crearDiagnostico(null, form({ lugarId: elegido.id, sitioWeb: "", busqueda: "dentista", radio: "3000" }));
    } catch (e) {
      destino = e.redirigeA;
    }
    const exp2 = await obtenerExpediente(orgPrueba, destino?.split("/").pop()?.split("?")[0]);
    ok(exp2?.negocio.name === elegido.nombre && exp2.negocio.lat !== null && exp2.negocio.openDataId, "desde datos abiertos guarda nombre, coordenadas y el vínculo a la fuente");
    // Sitio registrado que ya no existe: se prueba en vivo y el expediente guarda "no tiene" + la registrada aparte.
    const vivo = await comprobarSitioWeb("https://www.bioart.mx");
    const muerto = await comprobarSitioWeb("http://www.veterinariamendoza.com/");
    ok(vivo.abre && !muerto.abre && /dominio/.test(muerto.motivo ?? ""), `comprobación en vivo: bioart.mx abre; veterinariamendoza.com no (${muerto.motivo})`);
    const [vet] = await sql`select id, website from make_one.open_places where website ilike '%veterinariamendoza%' limit 1`;
    let destinoVet = null;
    try {
      await crearDiagnostico(null, form({ lugarId: vet.id, sitioModo: "ninguno", sitioWeb: "", busqueda: "veterinaria", radio: "3000" }));
    } catch (e) {
      destinoVet = e.redirigeA;
    }
    const idVet = destinoVet?.split("/").pop()?.split("?")[0];
    const expVet = await obtenerExpediente(orgPrueba, idVet);
    ok(expVet?.negocio.website === null && expVet.negocio.websiteRegistrado === vet.website && expVet.negocio.vertical === "veterinaria", "«No tiene página web»: sin sitio, con la registrada guardada aparte y giro veterinaria");
    let aExpedientes = null;
    try {
      await eliminarExpediente(form({ diagnosticoId: idVet }));
    } catch (e) {
      aExpedientes = e.redirigeA;
    }
    const [{ n: quedaDiag }] = await sql`select count(*)::int n from make_one.diagnoses where id = ${idVet}`;
    const [{ n: quedaNeg }] = await sql`select count(*)::int n from make_one.businesses where id = ${expVet.negocio.id}`;
    ok(aExpedientes === "/expedientes" && quedaDiag === 0 && quedaNeg === 0, "eliminar expediente borra el expediente y su negocio y regresa a Expedientes");

    // Mi ubicación: entorno hasta 12 km y "Analizar este negocio" (loop entre expedientes).
    const neg2 = exp2.negocio;
    const ent = await negociosDelEntorno(orgPrueba, { lat: neg2.lat, lng: neg2.lng, name: neg2.name, website: neg2.website, openDataSource: neg2.openDataSource, openDataId: neg2.openDataId, familia: neg2.vertical });
    const ordenado = ent.negocios.every((x, i, a) => i === 0 || a[i - 1].distanciaM <= x.distanciaM);
    ok(ent.negocios.length > 0 && ordenado && ent.negocios.every((x) => x.distanciaM <= 12_000) && !ent.negocios.some((x) => x.id === `${neg2.openDataSource}:${neg2.openDataId}`),
      `entorno a 12 km: ${ent.negocios.length} negocios del giro, por distancia y sin el propio negocio`);
    const vecino = ent.negocios[0];
    const pedirVecino = async (origenId, lugar = vecino.id) => {
      try {
        return { r: await analizarNegocioCercano(null, form({ origenId, lugar })) };
      } catch (e) {
        return { a: e.redirigeA };
      }
    };
    let rv = await pedirVecino(exp2.diagnostico.id);
    ok(/Primero termina/.test(rv.r?.error ?? ""), "no se analiza a un vecino antes de terminar el análisis del expediente");
    await sql`update make_one.diagnoses set analysis = analysis || '{"terminado": "2026-10-03T12:00:00Z"}'::jsonb where id = ${exp2.diagnostico.id}`;
    globalThis.__despues = [];
    rv = await pedirVecino(exp2.diagnostico.id);
    const idVecino = rv.a?.split("/").pop()?.split("?")[0];
    const [nuevo] = idVecino ? await sql`select d.origin_diagnosis_id, d.radius_m, d.customer_query, d.analysis, b.name, b.open_data_source || ':' || b.open_data_id as lugar from make_one.diagnoses d join make_one.businesses b on b.id = d.business_id where d.id = ${idVecino}` : [];
    ok(nuevo?.origin_diagnosis_id === exp2.diagnostico.id && nuevo.lugar === vecino.id && nuevo.radius_m === exp2.diagnostico.radiusM && nuevo.customer_query === exp2.diagnostico.customerQuery,
      `«Analizar este negocio» crea el expediente de ${nuevo?.name}, ligado al de origen, con su mismo radio y búsqueda`);
    ok(globalThis.__despues.length === 1 && nuevo?.analysis.iniciado && rv.a?.endsWith("?pestana=resumen"), "y arranca su análisis en segundo plano y abre su resumen");
    rv = await pedirVecino(exp2.diagnostico.id);
    const [{ n: copias }] = await sql`select count(*)::int n from make_one.diagnoses d join make_one.businesses b on b.id = d.business_id where d.organization_id = ${orgPrueba} and b.open_data_source || ':' || b.open_data_id = ${vecino.id}`;
    ok(copias === 1 && rv.a === `/expedientes/${idVecino}?pestana=resumen`, "pedirlo otra vez abre el mismo expediente, no lo duplica");
    const ent2 = await negociosDelEntorno(orgPrueba, { lat: neg2.lat, lng: neg2.lng, name: neg2.name, website: neg2.website, openDataSource: neg2.openDataSource, openDataId: neg2.openDataId, familia: neg2.vertical });
    ok(ent2.negocios.find((x) => x.id === vecino.id)?.expediente?.id === idVecino, "en el mapa ese vecino ya aparece con su expediente");
    rv = await pedirVecino("00000000-0000-0000-0000-000000000000");
    ok(rv.r?.error === "Expediente no encontrado.", "un expediente de origen ajeno no sirve");
    rv = await pedirVecino(exp2.diagnostico.id, "otra:cosa");
    ok(Boolean(rv.r?.error), `un negocio con formato inválido se rechaza: ${rv.r?.error}`);

    // "Analizar con N km": el radio explorado pasa al análisis.
    const radio = async (km, diag = exp2.diagnostico.id) => {
      try {
        return { r: await cambiarRadioAnalisis(null, form({ diagnosticoId: diag, radio: String(km * 1000) })) };
      } catch (e) {
        return { a: e.redirigeA };
      }
    };
    ok(/3, 6, 9 o 12/.test((await radio(5)).r?.error ?? ""), "un radio fuera de 3, 6, 9 o 12 km se rechaza");
    globalThis.__despues = [];
    const conRadio = await radio(6);
    const [r6] = await sql`select radius_m, analysis from make_one.diagnoses where id = ${exp2.diagnostico.id}`;
    ok(r6.radius_m === 6000 && !r6.analysis.terminado && globalThis.__despues.length === 1 && conRadio.a?.endsWith("?pestana=resumen"), "analizar con 6 km guarda el radio y vuelve a correr el análisis");
    ok(/en curso/.test((await radio(9)).r?.error ?? ""), "mientras corre no se puede cambiar otra vez");
    await sql`update make_one.diagnoses set status = 'publicado', analysis = '{}'::jsonb where id = ${exp2.diagnostico.id}`;
    ok(/borrador o en revisión/.test((await radio(9)).r?.error ?? ""), "un informe publicado no se vuelve a analizar");
    await sql`update make_one.diagnoses set status = 'borrador' where id = ${exp2.diagnostico.id}`;
    await sql`delete from make_one.diagnoses where id = ${idVecino}`;
  } else {
    console.log("(se omite la búsqueda: no hay datos abiertos cargados)");
  }

  const lista = await listarExpedientes(orgPrueba);
  ok(lista.some((f) => f.negocio === "Clínica de Prueba") && lista.every((f) => f.abierto === null), "la lista trae los expedientes, sin aperturas");
  const conteo = await contarPorEstado(orgPrueba, new Date(Date.now() - 86_400_000));
  ok(conteo.borrador === lista.length, `el conteo del mes ve ${lista.length} en borrador`);
  ok((await obtenerExpediente(orgPrueba, "00000000-0000-0000-0000-000000000000")) === null, "un id ajeno no devuelve nada");

  // 4) Requisitos y costos.
  const req = await requisitosAnalisis(orgPrueba);
  ok(req.find((x) => x.paso.startsWith("Ubicación"))?.listo === lugares > 0, "la ubicación queda lista cuando hay datos abiertos");
  ok(req.find((x) => x.paso === "Sitio del negocio")?.listo === true && req.find((x) => x.paso.startsWith("Reglas"))?.listo === true, "el sitio y las reglas no piden llave");
  const render = req.find((x) => x.paso.startsWith("Render"));
  const velocidad = req.find((x) => x.paso.startsWith("Velocidad"));
  ok(render?.listo === false && render.opcional === true && velocidad?.listo === false && velocidad.opcional === true, "sin Cloudflare ni PageSpeed, esos pasos aparecen como opcionales, no como faltantes");
  await registrarUso(orgPrueba, "pagespeed", "runPagespeed", 0);
  await registrarUso(orgPrueba, "pagespeed", "runPagespeed", 0);
  await registrarUso(orgPrueba, "modelo", "gpt-4.1-mini", 0.0123);
  const uso = await usoDelMes(orgPrueba);
  ok(uso.find((u) => u.servicio === "pagespeed")?.llamadas === 2, "el uso suma llamadas del mismo día");
  ok(Math.abs((uso.find((u) => u.servicio === "modelo")?.costo ?? 0) - 0.0123) < 1e-9, "y el costo estimado");

  // 5) Freno del mapa.
  let p = await estadoPresupuestoMapa(orgPrueba);
  ok(p.presupuesto === 700000 && p.usados === 0 && p.estado === "normal", "presupuesto inicial 700,000 y mapa normal");
  r = await guardarPresupuestoMapa(null, form({ presupuesto: "950,000" }));
  ok(r && !r.ok && r.mensaje.startsWith("Máximo"), `no deja pasar del 90 % de la cuenta: ${r?.mensaje}`);
  r = await guardarPresupuestoMapa(null, form({ presupuesto: "1 000" }));
  ok(r && !r.ok && r.mensaje.startsWith("Mínimo"), `ni bajar de 10,000: ${r?.mensaje}`);
  r = await guardarPresupuestoMapa(null, form({ presupuesto: "20,000" }));
  ok(r?.ok, `acepta 20,000 escrito con coma: ${r?.mensaje}`);
  const lote = (tiles) => reportarTiles(new Request("http://x/api/mapa/uso", { method: "POST", body: JSON.stringify({ tiles }) }));
  let res = await lote(13_000);
  ok(res.status === 400, "un lote de más de 5,000 tiles se rechaza");
  res = await lote(5_000);
  ok(res.status === 200 && (await res.json()).estado === "normal", "5,000 de 20,000: normal");
  await lote(5_000);
  res = await lote(4_000);
  ok((await res.json()).estado === "aviso", "14,000 de 20,000 (70 %): aviso");
  await lote(5_000);
  res = await lote(1_000);
  const fin = await res.json();
  ok(fin.estado === "pausa" && fin.usados === 20_000 && fin.porcentaje === 100, "20,000 de 20,000: pausa");
  res = await reportarTiles(new Request("http://x/api/mapa/uso", { method: "POST", body: "no es json" }));
  ok(res.status === 400, "un cuerpo que no es JSON se rechaza");
  const [{ dia }] = await sql`select day::text dia from make_one.api_usage where organization_id = ${orgPrueba} and service = 'carto_basemaps'`;
  ok(dia === new Date().toISOString().slice(0, 10), `los tiles se cuentan por día UTC como CARTO (${dia})`);

  // 6) Contador del mapa (código del navegador, con window simulado).
  const enviados = [];
  let pausado = false;
  globalThis.window = { location: { hostname: "diagnostico.tu-dominio.com" }, addEventListener() {}, removeEventListener() {} };
  globalThis.navigator ??= {};
  const beacons = [];
  Object.defineProperty(globalThis, "navigator", { value: { sendBeacon: (u, b) => beacons.push(JSON.parse(b)) }, configurable: true });
  globalThis.fetch = async (url, init) => {
    enviados.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ estado: "pausa" }));
  };
  const c = crearContadorTiles({ llave: "llave-prueba", alPausar: () => (pausado = true) });
  const t1 = c.transformRequest("https://tiles.basemaps.cartocdn.com/vectortiles/carto.streets/v1/14/1/2.mvt", "Tile");
  c.transformRequest("https://tiles.basemaps.cartocdn.com/fonts/Open%20Sans/0-255.pbf", "Glyphs");
  c.transformRequest("https://tiles.basemaps.cartocdn.com/vectortiles/carto.streets/v1/14/1/3.mvt", "Tile");
  const otro = c.transformRequest("https://example.com/a.png", "Image");
  ok(t1.url.endsWith("?key=llave-prueba") && otro.url === "https://example.com/a.png", "en tu dominio agrega la llave solo a CARTO");
  c.detener();
  ok(beacons.length === 1 && beacons[0].tiles === 2, "cuenta solo tiles (no fuentes) y los manda al cerrar");
  for (const host of ["localhost", "make-one.vercel.app"]) {
    globalThis.window.location.hostname = host;
    const otroHost = crearContadorTiles({ llave: "llave-prueba", alPausar: () => (pausado = true) });
    ok(!otroHost.transformRequest("https://tiles.basemaps.cartocdn.com/x.mvt", "Tile").url.includes("key="), `en ${host} no manda la llave (CARTO la rechazaría)`);
    otroHost.detener();
  }
  globalThis.fetch = fetchReal;
  delete globalThis.window;

  // 8) Invitaciones: el dueño invita; quien entra con ese correo verificado queda en el equipo.
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  r = await invitar(null, form({ correo: "Operador.Prueba@Example.com", rol: "operador" }));
  ok(r?.ok, `invitar: ${r?.mensaje}`);
  r = await invitar(null, form({ correo: "no-es-correo", rol: "operador" }));
  ok(r && !r.ok, `correo inválido se rechaza: ${r?.mensaje}`);
  const ID_OPERADOR = "user_prueba_operador_make_one";
  globalThis.__clerkPrueba = usuario(ID_OPERADOR, "operador.prueba@example.com", false);
  ok((await obtenerSesion()) === null, "con el correo sin verificar no entra");
  globalThis.__clerkPrueba = usuario(ID_OPERADOR, "operador.prueba@example.com");
  const op = await obtenerSesion();
  ok(op?.rol === "operador" && op.organizacionId === orgPrueba, "con el correo verificado entra como operador a ese equipo");
  let bloqueado = false;
  try {
    await invitar(null, form({ correo: "otro@example.com", rol: "dueno" }));
  } catch {
    bloqueado = true;
  }
  ok(bloqueado, "un operador no puede invitar");
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  await invitar(null, form({ correo: "pendiente@example.com", rol: "operador" }));
  const [pend] = await sql`select id from make_one.invitations where email = 'pendiente@example.com'`;
  await cancelarInvitacion(form({ invitacionId: pend.id }));
  const [{ n: quedan }] = await sql`select count(*)::int n from make_one.invitations where email = 'pendiente@example.com'`;
  ok(quedan === 0, "cancelar borra la invitación pendiente");
  await quitarMiembro(form({ miembroId: op.miembroId }));
  const [{ n: sigue }] = await sql`select count(*)::int n from make_one.memberships where clerk_user_id = ${ID_OPERADOR}`;
  ok(sigue === 0, "quitar a un miembro lo saca del equipo");
  // Acceso abierto con fecha de cierre. Cerrado (sin fecha), sin invitación no se entra; esto solo se
  // prueba si la organización real no está abierta, porque la cuenta de prueba caería en ella.
  const [{ n: otrasAbiertas }] = await sql`select count(*)::int n from make_one.organizations where id <> ${orgPrueba} and (settings->>'accesoAbiertoHasta')::timestamptz > now()`;
  if (otrasAbiertas === 0) {
    globalThis.__clerkPrueba = usuario("user_prueba_abierto_make_one", "sin-invitacion@example.com");
    ok((await obtenerSesion()) === null, "con el acceso cerrado, sin invitación no se entra");
  } else {
    console.log("(se omite «con el acceso cerrado no se entra»: la organización real tiene el acceso abierto ahora)");
  }
  // Abierto: sin invitación también se entra, como operador. La organización de prueba pasa un momento
  // a ser la más antigua para que las cuentas de prueba caigan en ella y no en la real.
  const manana = new Date(Date.now() + 86_400_000).toISOString();
  await sql`update make_one.organizations set created_at = '2000-01-01', settings = settings || ${JSON.stringify({ accesoAbiertoHasta: manana })}::jsonb where id = ${orgPrueba}`;
  globalThis.__clerkPrueba = usuario("user_prueba_abierto_make_one", "sin-invitacion@example.com");
  const abierto = await obtenerSesion();
  globalThis.__clerkPrueba = usuario(ID_OPERADOR, "operador.prueba@example.com");
  const deVuelta = await obtenerSesion();
  await sql`update make_one.organizations set created_at = now() where id = ${orgPrueba}`;
  ok(abierto?.rol === "operador" && abierto.organizacionId === orgPrueba, "sin invitación, con el correo verificado, entra como operador");
  ok(deVuelta?.rol === "operador" && deVuelta.organizacionId === orgPrueba, "quien fue quitado vuelve a quedar como operador si entra de nuevo");
  let sinPermiso = false;
  try {
    globalThis.__clerkPrueba = usuario("user_prueba_abierto_make_one", "sin-invitacion@example.com");
    await quitarMiembro(form({ miembroId: sesion.miembroId }));
  } catch {
    sinPermiso = true;
  }
  ok(sinPermiso, "quien entra sin invitación no puede quitar a nadie del equipo");
  // Y usa Make One igual que el dueño: busca, crea el expediente y lo manda a analizar.
  if (lugares > 0) {
    const hallados = (await buscarNegocio("farmacia, tuxtla", { lat: 16.7528, lng: -93.1167 })).candidatos;
    let destinoOp = null;
    try {
      await crearDiagnostico(null, form({ lugarId: hallados[0]?.id ?? "", sitioWeb: "", busqueda: "farmacia", radio: "3000" }));
    } catch (e) {
      destinoOp = e.redirigeA;
    }
    const idOp = destinoOp?.split("/").pop()?.split("?")[0];
    const expOp = idOp ? await obtenerExpediente(orgPrueba, idOp) : null;
    globalThis.__despues = [];
    const pedido = await pedirAnalisis(new Request("http://x/api", { method: "POST" }), { params: Promise.resolve({ id: idOp }) });
    ok(hallados.length > 0, `quien entra sin invitación busca igual que el dueño: "farmacia, tuxtla" da ${hallados.length} candidatos`);
    ok(expOp?.negocio.name === hallados[0]?.nombre && pedido.status === 202 && globalThis.__despues.length === 1, "y crea el expediente y lo manda a analizar");
  }
  // Al pasar la fecha, la primera visita de alguien del equipo cierra el acceso: salen quienes entraron
  // sin invitación; se quedan el dueño y quien tenía invitación.
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  await invitar(null, form({ correo: "invitada.prueba@example.com", rol: "operador" }));
  globalThis.__clerkPrueba = usuario("user_prueba_invitada_make_one", "invitada.prueba@example.com");
  await obtenerSesion();
  const [{ n: antesCierre }] = await sql`select count(*)::int n from make_one.memberships where organization_id = ${orgPrueba}`;
  await sql`update make_one.organizations set settings = settings || '{"accesoAbiertoHasta":"2020-01-01T00:00:00.000Z"}'::jsonb where id = ${orgPrueba}`;
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  const trasCierre = await obtenerSesion();
  const equipoCierre = (await sql`select clerk_user_id from make_one.memberships where organization_id = ${orgPrueba}`).map((f) => f.clerk_user_id).sort();
  const [{ settings: ajustesCierre }] = await sql`select settings from make_one.organizations where id = ${orgPrueba}`;
  ok(
    antesCierre === 4 && trasCierre?.rol === "dueno" && equipoCierre.join() === [ID_PRUEBA, "user_prueba_invitada_make_one"].sort().join(),
    `al pasar la fecha de cierre salen quienes entraron sin invitación; se quedan el dueño y la invitada (de ${antesCierre} quedan ${equipoCierre.length})`,
  );
  ok(!("accesoAbiertoHasta" in ajustesCierre), "y la fecha se borra: Make One vuelve a pedir invitación");

  // 9) Análisis SEO (menú 05): pedido validado, por organización, y reglas con un rastreo sintético.
  const seo = (cuerpo) => pedirSeo(new Request("http://x/api/seo", { method: "POST", body: JSON.stringify(cuerpo) }));
  globalThis.__despues = [];
  res = await seo({ url: "bioart.mx", palabraClave: "dentista en Tuxtla" });
  const { id: seoId } = await res.json();
  const [fs] = await sql`select organization_id, url, keyword, status from make_one.seo_audits where id = ${seoId}`;
  ok(res.status === 202 && fs?.organization_id === orgPrueba && fs.url === "https://bioart.mx" && fs.status === "en_curso", "pedir un análisis lo guarda en la organización, con https, en curso");
  ok(globalThis.__despues.length === 1, "y el análisis corre después de responder (after)");
  ok((await seo({ url: "sin-punto" })).status === 400 && (await seo({})).status === 400, "sin dirección o con una dirección inválida se rechaza");
  ok((await seo({ diagnosticoId: "00000000-0000-0000-0000-000000000000" })).status === 404, "un expediente ajeno no se puede usar");
  globalThis.__clerkPrueba = null;
  let aEntrar = null;
  try {
    await seo({ url: "bioart.mx" });
  } catch (e) {
    aEntrar = e.redirigeA;
  }
  ok(aEntrar === "/entrar", "sin sesión no se puede pedir (manda a entrar)");
  globalThis.__clerkPrueba = usuario("user_prueba_ajeno_make_one", "ajeno@example.com", false);
  ok((await seo({ url: "bioart.mx" })).status === 403, "una cuenta sin el correo verificado tampoco (403)");
  const [{ n: seoTotal }] = await sql`select count(*)::int n from make_one.seo_audits where organization_id = ${orgPrueba}`;
  ok(seoTotal === 1, "los pedidos rechazados no guardan nada");
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  let destinoSeo = null;
  try {
    await eliminarSeo(form({ seoId }));
  } catch (e) {
    destinoSeo = e.redirigeA;
  }
  const [{ n: quedaSeo }] = await sql`select count(*)::int n from make_one.seo_audits where id = ${seoId}`;
  ok(destinoSeo === "/seo" && quedaSeo === 0, "eliminar un análisis lo borra y regresa a Análisis SEO");
  const pagina = (o = {}) => ({
    url: "https://x.mx/", estado: 200, ms: 300, titulo: "Dentista en Tuxtla Gutiérrez | Clínica X",
    descripcion: "Consultorio dental en Tuxtla Gutiérrez con ortodoncia, implantes y limpieza. Agenda tu cita por WhatsApp hoy.",
    robots: null, canonica: "https://x.mx/", h1: ["Dentista en Tuxtla"], h2: 3, lang: "es", viewport: true, imagenes: 4, imagenesSinAlt: 0,
    og: { titulo: true, imagen: true }, favicon: true, jsonLd: { tipos: ["Dentist"], nombre: true, direccion: true, telefono: "9610000000", horario: true },
    telefonosEnlazados: ["9610000000"], palabras: 600, texto: "dentista en tuxtla gutierrez ortodoncia implantes", enlacesInternos: ["https://x.mx/ortodoncia"], enlacesExternos: [], ...o,
  });
  const rastreo = (o = {}) => ({
    inicio: "https://x.mx", urlFinal: "https://x.mx/", ok: true, https: true, httpRedirigeHttps: true,
    robotsTxt: { existe: true, bloqueaTodo: false, sitemaps: ["https://x.mx/sitemap.xml"], bloqueos: [] }, sitemap: { url: "https://x.mx/sitemap.xml", urls: 5 },
    paginas: [pagina(), pagina({ url: "https://x.mx/ortodoncia", titulo: "Ortodoncia en Tuxtla | Clínica X", h1: ["Ortodoncia"] })], rotos: [], enlacesRevisados: 5, leidoEn: new Date().toISOString(), ...o,
  });
  let rev;
  try {
    rev = revisarSeo(rastreo(), { palabraClave: "dentista en Tuxtla", ciudad: "Tuxtla Gutiérrez", claves: [], lcpMs: null, cls: null });
  } catch (e) {
    rev = e;
  }
  ok(Array.isArray(rev) && rev.length >= 18 && rev.every((x) => x.codigo && x.estado && x.evidencia && x.porQue && x.accion), `las reglas SEO revisan ${rev?.length} puntos con evidencia y acción`);
  ok(Array.isArray(rev) && rev.filter((x) => x.categoria === "Velocidad" && x.estado === "sin_medir").length === 2, "sin llave de PageSpeed, LCP y CLS quedan «sin medir», no reprobados");

  // 10) Enviar PDF por correo: solo el informe publicado, con correo de envío y PDF. No sale ningún
  //     correo: nodemailer está simulado y cada envío queda en globalThis.__correos.
  const pedirEnvio = (cuerpo, exp = id) =>
    enviarPdf(new Request(`https://make-one.prueba/api/diagnosticos/${exp}/enviar`, { method: "POST", body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: exp }) });
  const carta = { para: "Cliente@Example.com, copia@example.com", asunto: "Diagnóstico de captación digital · Clínica de Prueba", mensaje: "Hola" };
  res = await pedirEnvio(carta);
  ok(res.status === 409 && /Publica/.test((await res.json()).error), "un informe sin publicar no se envía");
  await sql`update make_one.diagnoses set status = 'publicado', share_token = 'tokenDePruebaServidor0001' where id = ${id}`;
  res = await pedirEnvio(carta);
  ok(res.status === 409 && /correo de envío/.test((await res.json()).error), "sin correo de envío configurado avisa y no manda");
  r = await guardarProveedor(null, form({ proveedor: "correo_gmail", usuario: "envios@example.com", contrasena: "abcd efgh ijkl mnop" }));
  ok(r?.ok && r.mensaje.includes("Gmail aceptó"), `el correo de envío se guarda y se comprueba: ${r?.mensaje}`);
  res = await pedirEnvio(carta);
  ok(res.status === 409 && /Cloudflare/.test((await res.json()).error), "sin llave de Cloudflare no hay PDF que adjuntar y no manda");
  let pdfPedido = null;
  globalThis.fetch = (url, init) => {
    if (!String(url).startsWith("https://api.cloudflare.com/")) return fetchReal(url, init);
    if (!String(url).endsWith("/browser-rendering/pdf")) return new Response(JSON.stringify({ success: true, result: { status: "active" } }));
    pdfPedido = JSON.parse(init.body).url;
    return new Response(Buffer.from("%PDF-1.7 de prueba"), { headers: { "content-type": "application/pdf" } });
  };
  await guardarProveedor(null, form({ proveedor: "cloudflare_browser_run", accountId: "cuenta-prueba", apiToken: "token-prueba-1234" }));
  globalThis.__correos = [];
  res = await pedirEnvio(carta);
  const enviado = await res.json();
  const correo = globalThis.__correos[0];
  ok(res.status === 200 && globalThis.__correos.length === 1 && enviado.mensaje?.includes("desde envios@example.com"), `con todo listo se envía una sola vez: ${enviado.mensaje ?? enviado.error}`);
  ok(correo?.m.from.address === "envios@example.com" && correo.m.to.join() === "cliente@example.com,copia@example.com" && correo.m.subject === carta.asunto, "sale del correo de envío, a los destinatarios escritos y con su asunto");
  const adjunto = correo?.m.attachments[0];
  ok(/^diagnostico-dx-\d{4}\.pdf$/.test(adjunto?.filename ?? "") && adjunto.contentType === "application/pdf" && adjunto.content.toString().startsWith("%PDF"), `lleva el PDF adjunto (${adjunto?.filename})`);
  ok(
    // La petición llega con el host make-one.prueba: el enlace y el PDF usan la dirección pública fija.
    correo?.m.text === "Hola\n\nInforme en línea: https://diagnostico.tu-dominio.com/informe/tokenDePruebaServidor0001" && pdfPedido === "https://diagnostico.tu-dominio.com/informe/tokenDePruebaServidor0001?pdf=1",
    "el mensaje termina con el enlace público del informe y el PDF sale de su hoja de impresión (sin tomar el host de la petición)",
  );
  ok(correo?.opciones.auth.pass === "abcdefghijklmnop", "la contraseña de aplicación se usa sin los espacios con que Google la muestra");
  res = await pedirEnvio({ ...carta, para: "cliente@example.com, no-es-correo" });
  ok(res.status === 400 && /no-es-correo/.test((await res.json()).error), "un destinatario mal escrito detiene el envío");
  res = await pedirEnvio({ ...carta, para: "a@x.mx b@x.mx c@x.mx d@x.mx e@x.mx f@x.mx" });
  ok(res.status === 400, "más de 5 destinatarios se rechaza");
  ok((await pedirEnvio(carta, "00000000-0000-0000-0000-000000000000")).status === 404, "un expediente ajeno no se puede enviar");
  globalThis.__clerkPrueba = usuario("user_prueba_ajeno_make_one", "ajeno@example.com", false);
  ok((await pedirEnvio(carta)).status === 403 && globalThis.__correos.length === 1, "una cuenta sin el correo verificado no puede enviar");
  globalThis.__clerkPrueba = usuario(ID_PRUEBA, "prueba@example.com");
  globalThis.fetch = fetchReal;

  // 11) Mapa del informe (teselas de CARTO): el radio ocupa el 80 % del alto, las teselas cubren todo el
  //     lienzo y las etiquetas no se enciman ni se salen.
  const TX = { lat: 16.7569, lng: -93.1292 };
  const pm = [
    { clave: "negocio", nombre: "Clínica Médica Veterinaria Dr. Mendoza", detalle: "su negocio", ...TX, mio: true },
    { clave: "A", nombre: "Clínica Veterinaria Nutryfarm", detalle: "1.4 km", lat: 16.7601, lng: -93.1175 },
    { clave: "B", nombre: "Veterinaria Petk Mitsu", detalle: "2.5 km", lat: 16.7565, lng: -93.1070 },
    { clave: "C", nombre: "Pet Care Veterinaria", detalle: "3.0 km", lat: 16.7612, lng: -93.1046 },
  ];
  const me = mapaEstatico(TX, 3000, pm);
  const cubre = Math.min(...me.teselas.map((t) => t.left)) <= 0 && Math.min(...me.teselas.map((t) => t.top)) <= 0
    && Math.max(...me.teselas.map((t) => t.left + t.lado)) >= me.W && Math.max(...me.teselas.map((t) => t.top + t.lado)) >= me.H;
  ok(Math.abs(me.radio.r - me.H * 0.4) < 1 && cubre && me.teselas.length <= 20, `mapa del informe: ${me.teselas.length} teselas cubren el lienzo y el radio de 3 km mide ${Math.round(me.radio.r)} de ${me.H}`);
  const mio = me.puntos.find((x) => x.mio);
  ok(Math.abs(mio.x - me.W / 2) < 0.01 && Math.abs(mio.y - me.H / 2) < 0.01, "el negocio queda al centro del mapa");
  const limpias = (clave, medidas) => {
    const cajas = me.puntos.map((x) => { const { w, h } = medidaEtiqueta(x, medidas); return { x0: x[clave].x, y0: x[clave].y, x1: x[clave].x + w, y1: x[clave].y + h }; });
    const encimadas = cajas.some((a, i) => cajas.some((b, j) => i < j && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0));
    return !encimadas && cajas.every((c) => c.x0 >= 0 && c.y0 >= 0 && c.x1 <= me.W && c.y1 <= me.H);
  };
  ok(limpias("etiqueta", PANTALLA) && limpias("etiquetaImpresion", IMPRESION), "las etiquetas no se enciman ni se salen, en pantalla ni en la hoja impresa, aunque los negocios estén juntos");
  ok(urlTesela({ z: 13, x: 1932, y: 3720 }, "llave-x").endsWith("@2x.png?key=llave-x") && !urlTesela({ z: 13, x: 1932, y: 3720 }, null).includes("key="), "la llave de CARTO solo va en las teselas cuando se pide desde tu dominio");

  // 7) Reglas con hechos sintéticos (sin red ni base).
  const sitio = (o = {}) => ({
    url: "https://x.mx", ok: true, leidoEn: new Date().toISOString(), paginas: ["https://x.mx"], https: true, viewport: true,
    telefonoClicable: false, telefonos: { enlazados: [], comoTexto: ["9610000000"] },
    whatsapp: { enlaces: 0, numeros: [], prellenado: false }, reserva: null, formulario: { hay: false },
    tratamientos: { paginas: [], mencionados: ["ortodoncia"] }, precios: { hay: false }, medicion: { ids: [] },
    datosEstructurados: { telefonos: [] }, sinIa: false, ...o,
  });
  const conWa = { whatsapp: { enlaces: 1, numeros: ["9611111111"], prellenado: true }, telefonoClicable: true, telefonos: { enlazados: ["9611111111"], comoTexto: [] } };
  const negocio = { clave: "negocio", nombre: "N", sitio: sitio() };
  const grupo3 = ["A", "B", "C"].map((k, i) => ({ clave: k, nombre: k, sitio: sitio(i < 2 ? conWa : {}) }));
  const cmp = comparar(negocio, grupo3);
  ok(cmp.filas.find((f) => f.clave === "whatsapp").marca === "brecha", "2 de 3 con WhatsApp y el negocio no: brecha");
  const grupoMitad = ["A", "B"].map((k, i) => ({ clave: k, nombre: k, sitio: sitio(i === 0 ? conWa : {}) }));
  ok(comparar(negocio, grupoMitad).filas.find((f) => f.clave === "whatsapp").marca === null, "1 de 2 (no es mayoría): sin marca");
  const hs = evaluar(negocio, grupo3, "1 oct 2026");
  const codigos = hs.map((h) => h.codigo);
  ok(codigos.includes("CONT-01") && codigos.includes("CONT-04") && codigos.includes("OFE-02") && codigos.includes("MED-01"), `reglas disparadas: ${codigos.join(", ")}`);
  ok(hs.every((h) => h.tipo === "fortaleza" || (h.partes.hallazgo && h.partes.evidencia && h.partes.porQue && h.partes.accion && h.partes.noSignifica)), "cada oportunidad trae sus siete partes");
  ok(hs.find((h) => h.codigo === "CONT-01").prioridad === "alta" && hs.find((h) => h.codigo === "MED-01").prioridad === "baja", "prioridad por regla pública: contacto alta, medición baja");
  const fuerte = evaluar({ clave: "negocio", nombre: "N", sitio: sitio({ ...conWa, reserva: { proveedor: "Bewe", evidencia: { url: "x" } } }) }, grupo3, "1 oct 2026");
  const f = fuerte.find((h) => h.codigo === "F-CONT-06");
  ok(f && f.partes.evidencia.includes("Ninguno de los 3 negocios del grupo"), `fortaleza con ventaja bien redactada: «${f?.partes.evidencia}»`);
  ok(evaluar({ clave: "negocio", nombre: "N", sitio: null }, grupo3, "hoy")[0].codigo === "SIT-01", "sin sitio propio: SIT-01");
  ok(plazo({ esfuerzo: "bajo", quien: "usted" }) === "Esta semana" && plazo({ esfuerzo: "medio", quien: "Tu Empresa" }) === "Proyecto", "plazos del plan");
  ok(!esSitioPropio("https://www.facebook.com/x") && !esSitioPropio("http://m.me/x") && !esSitioPropio("https://doctoralia.com.mx/y") && esSitioPropio("https://www.bioart.mx"), "directorios y redes no cuentan como sitio propio");
  ok(espacioPrevistoMb(266, 173_254) <= TOPE_CON_ZONA_MB && espacioPrevistoMb(266, 500_000) > TOPE_CON_ZONA_MB, "una zona del tamaño de Lima cabe en la base; una metrópoli de 500 mil negocios no se carga");
} catch (e) {
  fallas++;
  console.log("FALLA inesperada:", e.stack ?? e.message);
} finally {
  await limpiar();
}
console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
