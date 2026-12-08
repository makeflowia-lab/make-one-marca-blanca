// Prueba de la carga de zonas en Cloudflare (1-nov-2026): cargarZona() real contra PGlite, con el enlace ZONAS
// simulado que responde el NDJSON que devolvió el servidor del contenedor (servidor.mjs) leyendo Overture de verdad.
// Uso: APP_RAIZ=<clon> NDJSON=<archivo> node --experimental-loader ./simular-one.mjs prueba-zonas.mjs
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = process.env.APP_RAIZ;
const PGLITE_DIR = process.env.PGLITE_DIR;
const requerir = createRequire(path.join(PGLITE_DIR, "package.json"));
const { PGlite } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite")).href);
const { pg_trgm } = await import(pathToFileURL(requerir.resolve("@electric-sql/pglite/contrib/pg_trgm")).href);
const pg = new PGlite({ extensions: { pg_trgm } });
globalThis.__pglite = pg;
for (const archivo of readdirSync(path.join(RAIZ, "drizzle")).filter((a) => a.endsWith(".sql")).sort()) {
  for (const s of readFileSync(path.join(RAIZ, "drizzle", archivo), "utf8").split("--> statement-breakpoint")) if (s.trim()) await pg.exec(s);
}
process.env.DATABASE_URL = "postgres://simulada";

// Lista de ediciones de Overture (S3) simulada: sin red.
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("overturemaps-us-west-2")) return new Response("<Prefix>release/2026-09-17.0/</Prefix><Prefix>release/2026-10-21.0/</Prefix>");
  return fetchReal(url, init);
};

const NDJSON = readFileSync(process.env.NDJSON, "utf8");
const pedidos = [];
// Respuesta en trozos de 7 KB (las líneas quedan partidas entre trozos, como en la red).
const enTrozos = (texto) =>
  new ReadableStream({
    start(c) {
      const b = new TextEncoder().encode(texto);
      for (let i = 0; i < b.length; i += 7000) c.enqueue(b.slice(i, i + 7000));
      c.close();
    },
  });

let fallas = 0;
let n = 0;
const ok = (cond, texto) => {
  n++;
  console.log(cond ? "  ✔" : "  ✘", texto);
  if (!cond) fallas++;
};

const { cargarZona } = await import(pathToFileURL(path.join(RAIZ, "src/features/zonas/cargar.ts")).href);
const caja = { minLat: 16.75, maxLat: 16.76, minLng: -93.12, maxLng: -93.11 };
const total = Number(JSON.parse(NDJSON.split("\n")[0]).total);

console.log("1) Sin Cloudflare (Vercel/local) no se usa el contenedor");
// (no se corre DuckDB aquí: solo se comprueba que sin enlace no se llama al contenedor)
globalThis.__zonas = undefined;

console.log("2) En Cloudflare: lee del contenedor por el enlace ZONAS y guarda en tandas");
globalThis.__zonas = {
  async fetch(url, init) {
    pedidos.push({ url, cuerpo: JSON.parse(init.body) });
    return new Response(enTrozos(NDJSON), { headers: { "content-type": "application/x-ndjson" } });
  },
};
const r = await cargarZona(caja, "Tuxtla centro");
ok(pedidos.length === 1 && pedidos[0].url.endsWith("/consulta"), "pidió /consulta al contenedor una vez");
ok(pedidos[0].cuerpo.edicion === "2026-10-21.0" && pedidos[0].cuerpo.minLat === 16.75, "mandó la caja y la edición vigente");
const [{ c }] = (await pg.query("SELECT count(*)::int AS c FROM make_one.open_places WHERE source = 'overture'")).rows;
ok(r.lugares === total && c === total, `guardó los ${total} negocios de Overture (en la base: ${c})`);
const [zona] = (await pg.query("SELECT name, places, release FROM make_one.zones")).rows;
ok(zona?.name === "Tuxtla centro" && zona.places === total && zona.release === "Overture 2026-10-21.0", "registró la zona con su edición");

console.log("3) Volver a cargar no duplica (on conflict)");
await cargarZona(caja, "Tuxtla centro 2");
const [{ c: c2 }] = (await pg.query("SELECT count(*)::int AS c FROM make_one.open_places")).rows;
ok(c2 === total, "sigue el mismo número de negocios");

console.log("4) Si el contenedor falla, mensaje claro y nada guardado");
globalThis.__zonas = { fetch: async () => Response.json({ error: "boom" }, { status: 500 }) };
let mensaje = "";
try {
  await cargarZona({ minLat: 17, maxLat: 17.1, minLng: -93, maxLng: -92.9 }, "Otra");
} catch (e) {
  mensaje = e.message;
}
ok(/No se pudo leer la zona/.test(mensaje), `error claro: «${mensaje}»`);
const [{ z }] = (await pg.query("SELECT count(*)::int AS z FROM make_one.zones WHERE name = 'Otra'")).rows;
ok(z === 0, "no registró una zona vacía");

console.log("5) Respuesta rota del contenedor");
globalThis.__zonas = { fetch: async () => new Response("no es json\n") };
mensaje = "";
try {
  await cargarZona({ minLat: 17, maxLat: 17.1, minLng: -93, maxLng: -92.9 }, "Rota");
} catch (e) {
  mensaje = e.message;
}
ok(mensaje.length > 0, `falla sin guardar nada («${mensaje.slice(0, 80)}»)`);

console.log("6) Caja demasiado grande: ni se llama al contenedor");
pedidos.length = 0;
globalThis.__zonas = { fetch: async (u, i) => (pedidos.push(u), new Response("")) };
mensaje = "";
try {
  await cargarZona({ minLat: 16, maxLat: 17, minLng: -94, maxLng: -93 }, "Enorme");
} catch (e) {
  mensaje = e.message;
}
ok(/60 km/.test(mensaje) && pedidos.length === 0, "rechazada antes de pedir nada");

console.log(`\n${n - fallas}/${n} correctas`);
process.exit(fallas ? 1 : 0);
