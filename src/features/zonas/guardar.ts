// Guarda lugares de Overture en make_one.open_places y registra la zona. Lo usan el script
// scripts/datos/importar-overture.mjs y la carga de zonas desde la app (sin alias "@/": Node lo
// importa directo). Solo se guarda si hay teléfono o correo, nunca el dato.
import { familiaDe, legible } from "../giros/familias.ts";
import { normalizar } from "../../shared/lib/texto.ts";

type Consulta = { query: (texto: string, parametros: unknown[]) => Promise<unknown> };

export type LugarOverture = {
  id: string;
  name: string | null;
  basic_category?: string | null;
  categoria?: string | null;
  websites?: string[] | null;
  socials?: string[] | null;
  tel?: boolean | null;
  correo?: boolean | null;
  direccion?: string | null;
  localidad?: string | null;
  region?: string | null;
  pais?: string | null;
  lon: number;
  lat: number;
};

const COLUMNAS = ["source", "source_id", "release", "name", "name_norm", "category", "activity", "familia", "country", "address", "municipality", "state", "lat", "lng", "website", "facebook", "has_phone", "has_email"];

// `seguir` (opcional) se consulta antes de cada tanda de 4 lotes: si responde false se deja de guardar
// y se devuelve lo guardado hasta ahí. La carga de zonas lo usa para no rebasar el tope de la base
// cuando dos cargas se enciman; el script de importación no lo pasa y guarda todo como siempre.
export async function guardarOverture(sql: Consulta, lugares: LugarOverture[], edicion: string, seguir?: () => Promise<boolean>): Promise<number> {
  const validos = lugares.filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  // Lotes de 1,000 filas (18,000 parámetros, bajo el tope de Postgres) y 4 lotes a la vez.
  const TAM = 1000;
  const lotes: LugarOverture[][] = [];
  for (let i = 0; i < validos.length; i += TAM) lotes.push(validos.slice(i, i + TAM));
  let guardados = 0;
  const guardarLote = async (crudo: LugarOverture[]) => {
    const lote = crudo.map((p) => {
      const categoria = p.categoria ?? p.basic_category ?? null;
      return {
        source: "overture",
        source_id: p.id,
        release: edicion,
        name: String(p.name).replace(/\s+/g, " ").trim(),
        name_norm: normalizar(p.name),
        category: `overture:${categoria ?? "sin_categoria"}`,
        activity: categoria ? legible(categoria) : null,
        familia: familiaDe("overture", categoria, p.basic_category ?? null),
        country: p.pais ?? null,
        address: p.direccion ?? null,
        municipality: p.localidad ?? null,
        state: p.region ?? null,
        lat: p.lat,
        lng: p.lon,
        website: p.websites?.[0] ?? null,
        facebook: (p.socials ?? []).find((s) => /facebook\.com/i.test(s)) ?? null,
        has_phone: Boolean(p.tel),
        has_email: Boolean(p.correo),
      } as Record<string, unknown>;
    });
    const valores: unknown[] = [];
    const marcas = lote.map((_, k) => `(${COLUMNAS.map((__, j) => `$${k * COLUMNAS.length + j + 1}`).join(",")})`);
    for (const f of lote) valores.push(...COLUMNAS.map((c) => f[c]));
    await sql.query(
      `insert into make_one.open_places (${COLUMNAS.join(",")}) values ${marcas.join(",")}
       on conflict (source, source_id) do update set
         release = excluded.release, name = excluded.name, name_norm = excluded.name_norm, category = excluded.category,
         activity = excluded.activity, familia = excluded.familia, country = excluded.country, address = excluded.address,
         municipality = excluded.municipality, state = excluded.state, lat = excluded.lat, lng = excluded.lng,
         website = excluded.website, facebook = excluded.facebook, has_phone = excluded.has_phone, has_email = excluded.has_email,
         imported_at = now()`,
      valores,
    );
    guardados += lote.length;
  };
  for (let i = 0; i < lotes.length; i += 4) {
    if (seguir && !(await seguir())) break;
    await Promise.all(lotes.slice(i, i + 4).map(guardarLote));
  }
  return guardados;
}

export async function registrarZona(
  sql: Consulta,
  zona: { nombre: string; fuente: string; edicion: string; minLat: number; minLng: number; maxLat: number; maxLng: number; lugares: number },
) {
  await sql.query(
    `insert into make_one.zones (name, source, release, min_lat, min_lng, max_lat, max_lng, places) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [zona.nombre, zona.fuente, zona.edicion, zona.minLat, zona.minLng, zona.maxLat, zona.maxLng, zona.lugares],
  );
}
