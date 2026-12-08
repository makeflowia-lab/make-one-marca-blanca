import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { normalizar } from "@/shared/lib/texto";
import { MARCA } from "@/config/marca";

type Punto = { lat: number; lng: number };

// Ubica una ciudad o lugar escrito por el operador ("Tuxtla", "Monterrey", "Madrid, España") para saber
// dónde buscar, prefiriendo lo que está cerca de donde se mira el mapa (hay muchas "Tuxtla").
// 1) Municipios de los datos ya cargados cerca del mapa. 2) Nominatim de OpenStreetMap, sesgado a la
// zona del mapa: una consulta por búsqueda con ciudad, identificada y con atribución, dentro de su
// política de uso ligero. Datos © OpenStreetMap contributors (ODbL).
export async function ubicarLugar(lugar: string, cerca?: Punto): Promise<{ lat: number; lng: number; nombre: string } | null> {
  const q = lugar.trim();
  if (q.length < 3) return null;

  if (cerca && Number.isFinite(cerca.lat)) {
    const buscado = normalizar(q);
    const r = await db.execute<{ municipio: string; lat: number; lng: number }>(sql`
      select municipality as municipio, avg(lat) as lat, avg(lng) as lng
      from make_one.open_places
      where municipality is not null
        and translate(lower(municipality), 'áéíóúüñ', 'aeiouun') like ${buscado + "%"}
        and lat between ${cerca.lat - 1.5} and ${cerca.lat + 1.5} and lng between ${cerca.lng - 1.5} and ${cerca.lng + 1.5}
      group by municipality
      order by count(*) desc
      limit 1`);
    const m = r.rows[0];
    if (m) return { lat: Number(m.lat), lng: Number(m.lng), nombre: m.municipio };
  }

  try {
    const params = new URLSearchParams({ q, format: "jsonv2", limit: "1", "accept-language": "es" });
    if (cerca && Number.isFinite(cerca.lat)) {
      params.set("viewbox", [cerca.lng - 5, cerca.lat + 5, cerca.lng + 5, cerca.lat - 5].join(","));
      params.set("bounded", "0");
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { "User-Agent": `MakeOne/0.2 (+${MARCA.sitioWeb})` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const [r] = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    return r ? { lat: Number(r.lat), lng: Number(r.lon), nombre: r.display_name.split(",").slice(0, 2).join(",").trim() } : null;
  } catch {
    return null;
  }
}
