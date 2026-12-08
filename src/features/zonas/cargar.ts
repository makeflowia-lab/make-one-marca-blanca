import "server-only";
import { tmpdir } from "node:os";
import { and, gte, lte } from "drizzle-orm";
import { db, schema, sqlNeon } from "@/db";
import { guardarOverture, registrarZona, type LugarOverture } from "./guardar";
import { olvidarResumenDatosAbiertos } from "@/features/datos-abiertos/servicio";

// Carga bajo demanda de los negocios de una zona del mundo desde Overture Maps (S3 público, sin
// cuenta), con DuckDB. Así Make One busca en cualquier ciudad sin depender de Google. En Cloudflare, DuckDB
// corre en el contenedor make-one-zonas (cloudflare/zonas/), porque un Worker no carga módulos nativos.

const S3 = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com";

// Edición más reciente publicada (Overture borra las viejas a los pocos meses).
export async function edicionVigente(): Promise<string> {
  const res = await fetch(`${S3}/?list-type=2&prefix=release/&delimiter=/`, { signal: AbortSignal.timeout(15_000) });
  const xml = await res.text();
  const ediciones = [...xml.matchAll(/<Prefix>release\/([^/<]+)\/<\/Prefix>/g)].map((m) => m[1]).filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e));
  if (!ediciones.length) throw new Error("No se pudo leer la lista de ediciones de Overture.");
  return ediciones.sort().at(-1)!;
}

// Zonas cargadas que cubren este punto (Overture trae sitios y redes; el DENUE, la cifra oficial en México).
export async function zonasQueCubren(lat: number, lng: number) {
  return db
    .select({ fuente: schema.zones.source, nombre: schema.zones.name, edicion: schema.zones.release })
    .from(schema.zones)
    .where(and(lte(schema.zones.minLat, lat), gte(schema.zones.maxLat, lat), lte(schema.zones.minLng, lng), gte(schema.zones.maxLng, lng)));
}

// Espacio de la base: la carga se frena antes de llenarla (Neon gratis: 0.5 GB por proyecto).
export const LIMITE_BASE_MB = 420;
export async function espacioBaseMb(): Promise<number> {
  const r = (await sqlNeon`select pg_database_size(current_database()) / 1048576.0 as mb`) as { mb: number }[];
  return Math.round(Number(r[0]?.mb ?? 0));
}

// Una metrópoli sola puede llenar la base (Neon corta las escrituras en 512 MB y Make One deja de
// guardar para todos): antes de guardar una zona se calcula en cuánto quedaría. Peso por negocio
// medido el 5-oct-2026: 257 MB de open_places entre 459,338 negocios.
const MB_POR_NEGOCIO = 0.0006;
export const TOPE_CON_ZONA_MB = 470;
export function espacioPrevistoMb(mbActual: number, negocios: number): number {
  return Math.round(mbActual + negocios * MB_POR_NEGOCIO);
}

type FilaCruda = Omit<LugarOverture, "websites" | "socials"> & { websites: unknown; socials: unknown };
type Caja = { minLat: number; minLng: number; maxLat: number; maxLng: number };
// Lectura de Overture: cuántos negocios trae la caja y los negocios en tandas (para no tenerlos todos en memoria).
type Lectura = { total: number; tandas: AsyncIterable<FilaCruda[]>; cancelar: () => Promise<void> };
const TANDA = 4000; // 4 lotes de guardarOverture: entre tanda y tanda se vuelve a medir la base

const n = (x: number) => Number(x.toFixed(6));

// Vercel y local: DuckDB en el mismo proceso.
async function leerConDuckDB(caja: Caja, edicion: string): Promise<Lectura> {
  const { DuckDBInstance } = await import("@duckdb/node-api");
  const instancia = await DuckDBInstance.create(":memory:");
  const con = await instancia.connect();
  const tmp = tmpdir().replace(/\\/g, "/");
  await con.run(`SET home_directory='${tmp}'; SET extension_directory='${tmp}/duckdb_ext';`);
  await con.run("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';");
  const origen = `s3://overturemaps-us-west-2/release/${edicion}/theme=places/type=place/*`;
  const lector = await con.runAndReadAll(`
    SELECT id, names.primary AS name, basic_category, taxonomy.primary AS categoria, websites, socials,
      len(phones) > 0 AS tel, len(emails) > 0 AS correo,
      addresses[1].freeform AS direccion, addresses[1].locality AS localidad, addresses[1].region AS region, addresses[1].country AS pais,
      bbox.xmin AS lon, bbox.ymin AS lat
    FROM read_parquet('${origen}', hive_partitioning=1)
    WHERE bbox.xmin BETWEEN ${n(caja.minLng)} AND ${n(caja.maxLng)} AND bbox.ymin BETWEEN ${n(caja.minLat)} AND ${n(caja.maxLat)}
      AND names.primary IS NOT NULL`);
  const filas = lector.getRowObjectsJson() as unknown as FilaCruda[];
  con.closeSync();
  async function* tandas() {
    for (let i = 0; i < filas.length; i += TANDA) yield filas.slice(i, i + TANDA);
  }
  return { total: filas.length, tandas: tandas(), cancelar: async () => {} };
}

// Cloudflare: el Worker no carga DuckDB; lo hace el contenedor make-one-zonas (enlace de servicio ZONAS,
// cloudflare/zonas/), que responde NDJSON: 1.ª línea {"total": N} y luego un negocio por línea.
type Enlace = { fetch: (url: string, init?: RequestInit) => Promise<Response> };
async function enlaceDeZonas(): Promise<Enlace | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as { ZONAS?: Enlace };
    return env.ZONAS ?? null;
  } catch {
    return null; // fuera de Cloudflare (Vercel, local)
  }
}

async function leerDelContenedor(enlace: Enlace, caja: Caja, edicion: string): Promise<Lectura> {
  const res = await enlace.fetch("https://make-one-zonas/consulta", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...caja, edicion }),
  });
  if (!res.ok || !res.body) {
    const detalle = (await res.json().catch(() => null)) as { error?: string } | null;
    console.error("[zonas] el cargador respondió", res.status, detalle?.error ?? "");
    throw new Error("No se pudo leer la zona de Overture Maps en este momento. Intenta de nuevo en unos minutos.");
  }
  const lector = res.body.pipeThrough(new TextDecoderStream()).getReader();
  async function* lineas(): AsyncGenerator<unknown> {
    let resto = "";
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      resto += value;
      let i: number;
      while ((i = resto.indexOf("\n")) >= 0) {
        const linea = resto.slice(0, i);
        resto = resto.slice(i + 1);
        if (linea.trim()) yield JSON.parse(linea);
      }
    }
    if (resto.trim()) yield JSON.parse(resto);
  }
  const it = lineas();
  const primera = await it.next().catch(() => ({ done: true, value: undefined }));
  const total = Number((primera.value as { total?: unknown } | undefined)?.total);
  if (primera.done || !Number.isFinite(total)) throw new Error("El cargador de zonas no respondió bien. Intenta de nuevo.");
  async function* tandas() {
    let tanda: FilaCruda[] = [];
    for await (const f of it) {
      tanda.push(f as FilaCruda);
      if (tanda.length >= TANDA) {
        yield tanda;
        tanda = [];
      }
    }
    if (tanda.length) yield tanda;
  }
  return { total, tandas: tandas(), cancelar: () => lector.cancel().catch(() => {}) };
}

export async function cargarZona(caja: Caja, nombre: string) {
  const alto = caja.maxLat - caja.minLat;
  const ancho = caja.maxLng - caja.minLng;
  if (alto <= 0 || ancho <= 0 || alto > 0.6 || ancho > 0.6) throw new Error("La zona debe medir menos de unos 60 km por lado: acerca el mapa.");
  const mb = await espacioBaseMb();
  if (mb > LIMITE_BASE_MB) throw new Error(`La base ya ocupa ${mb} MB de unos 500: antes de cargar otra zona hay que borrar las que ya no se usen (lo hace el dueño en Configuración).`);
  const edicion = await edicionVigente();
  const enlace = await enlaceDeZonas();
  const lectura = enlace ? await leerDelContenedor(enlace, caja, edicion) : await leerConDuckDB(caja, edicion);
  // Otra carga pudo terminar mientras se leía Overture (unos 20 s): se vuelve a medir antes de decidir.
  const previsto = espacioPrevistoMb(await espacioBaseMb(), lectura.total);
  if (previsto > TOPE_CON_ZONA_MB) {
    await lectura.cancelar();
    throw new Error(
      `Esta zona trae ${lectura.total.toLocaleString("es-MX")} negocios y la base quedaría en unos ${previsto} MB de 500: antes de cargarla hay que borrar zonas que ya no se usen (lo hace el dueño en Configuración).`,
    );
  }
  // Dos cargas a la vez pasarían las dos la cuenta de arriba. El cliente HTTP de Neon no sostiene un
  // candado entre consultas, así que antes de cada tanda de lotes (unos 2.4 MB) se vuelve a medir la
  // base y la carga se detiene en el tope. Si no se puede medir, sigue como antes.
  let detenida = false;
  const seguir = async () => {
    if ((await espacioBaseMb().catch(() => 0)) > TOPE_CON_ZONA_MB) detenida = true;
    return !detenida;
  };
  let guardados = 0;
  for await (const tanda of lectura.tandas) {
    const lugares: LugarOverture[] = tanda.map((f) => ({
      ...f,
      lat: Number(f.lat),
      lon: Number(f.lon),
      websites: Array.isArray(f.websites) ? (f.websites as string[]) : null,
      socials: Array.isArray(f.socials) ? (f.socials as string[]) : null,
    }));
    guardados += await guardarOverture(sqlNeon, lugares, `Overture ${edicion}`, seguir);
    if (detenida) {
      await lectura.cancelar();
      break;
    }
  }
  // Lo guardado queda registrado como zona aunque esté incompleta, para que el dueño pueda borrarlo
  // (si se detuvo antes de guardar nada, no se registra una zona vacía).
  olvidarResumenDatosAbiertos();
  if (!detenida || guardados > 0) {
    await registrarZona(sqlNeon, { nombre: detenida ? `${nombre} (incompleta)` : nombre, fuente: "overture", edicion: `Overture ${edicion}`, ...caja, lugares: guardados });
  }
  if (detenida) {
    throw new Error(
      `La base llegó a su tope mientras se cargaba esta zona: se guardaron ${guardados.toLocaleString("es-MX")} de ${lectura.total.toLocaleString("es-MX")} negocios. Antes de cargar más hay que borrar zonas que ya no se usen (lo hace el dueño en Configuración).`,
    );
  }
  return { edicion, lugares: guardados };
}
