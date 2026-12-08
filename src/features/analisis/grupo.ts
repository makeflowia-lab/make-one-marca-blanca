import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

// Grupo de comparación sin Google: los negocios del mismo giro (familia) más cercanos, dentro del
// radio, que publican un sitio propio en el DENUE u Overture. El conteo de mercado es el del DENUE
// cuando hay (cifra oficial citable en México); si no, el de negocios únicos entre fuentes. Los
// duplicados entre fuentes se unen (misma web o muy cerca y mismo nombre).

export const TAMANO_GRUPO = 4;
// Se revisan más candidatos porque muchos sitios registrados ya no abren; quedan los primeros que sí.
export const CANDIDATOS = 12;

const NO_ES_SITIO_PROPIO =
  /(^|\.)(instagram|facebook|fb|twitter|x|tiktok|youtube|linkedin|linktr|wa|wa\.link|whatsapp|google|goo|doctoralia|docplanner|topdoctors|doctoranytime|seccionamarilla|paginasamarillas|yelp|mercadolibre|foursquare|tripadvisor)\.[a-z.]+$/i;

export function dominio(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function esSitioPropio(url: string | null | undefined): boolean {
  const d = dominio(url);
  if (!d || !d.includes(".")) return false;
  if (d === "maps.app.goo.gl" || d.endsWith("wa.link") || d === "m.me" || d.endsWith("messenger.com")) return false;
  return !NO_ES_SITIO_PROPIO.test(d);
}

const palabras = (n: string) =>
  new Set(
    n
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length >= 4 && !["consultorio", "dental", "clinica", "odontologia", "dentista", "centro", "especialidades", "veterinaria", "restaurante", "taller", "salon", "estetica", "farmacia", "hotel", "despacho"].includes(p)),
  );
const comparten = (a: string, b: string) => {
  const pa = palabras(a);
  return [...palabras(b)].some((p) => pa.has(p));
};

export type Lugar = {
  id: string;
  source: string;
  sourceId: string;
  release: string;
  name: string;
  website: string | null;
  facebook: string | null;
  lat: number;
  lng: number;
  distanciaM: number;
};

// Distancia en metros (haversine) desde el negocio.
const distancia = (lat: number, lng: number) =>
  sql<number>`6371000 * 2 * asin(sqrt(power(sin(radians(lat - ${lat}) / 2), 2) + cos(radians(${lat})) * cos(radians(lat)) * power(sin(radians(lng - ${lng}) / 2), 2)))`;

// limite: solo para listas que se recortan después (Mi ubicación); el análisis cuenta todo el giro y no lo pasa.
export async function lugaresCercanos(lat: number, lng: number, radioM: number, familia: string, limite?: number): Promise<Lugar[]> {
  const grados = radioM / 111_000;
  const d = distancia(lat, lng);
  const tope = limite ? sql` limit ${limite}` : sql``;
  const r = await db.execute<Lugar & { distanciaM: string | number }>(sql`
    select id, source, source_id as "sourceId", release, name, website, facebook, lat, lng, ${d} as "distanciaM"
    from make_one.open_places
    where familia = ${familia}
      and lat between ${lat - grados} and ${lat + grados}
      and lng between ${lng - grados * 1.1} and ${lng + grados * 1.1}
      and ${d} <= ${radioM}
    order by ${d}${tope}`);
  return r.rows.map((x) => ({ ...x, lat: Number(x.lat), lng: Number(x.lng), distanciaM: Math.round(Number(x.distanciaM)) }));
}

export type ResultadoGrupo = {
  conteoDenue: number;
  conteoUnicos: number;
  ediciones: string[];
  grupo: Lugar[];
  sinSitioCercanos: number;
};

export type NegocioBase = { lat: number; lng: number; name: string; website: string | null; openDataSource: string | null; openDataId: string | null; familia: string };

// Une DENUE y Overture (el mismo negocio aparece en ambos con la misma web o muy cerca) y quita al
// propio negocio. Conserva el orden por distancia.
// tope: deja de unir al pasar de ese número de negocios distintos (Mi ubicación recorta a los más cercanos).
export function unirFuentes(negocio: NegocioBase, cercanos: Lugar[], tope = Infinity): Lugar[] {
  const domNegocio = dominio(negocio.website);
  const esElNegocio = (l: Lugar) =>
    (l.source === negocio.openDataSource && l.sourceId === negocio.openDataId) ||
    (domNegocio !== null && dominio(l.website) === domNegocio) ||
    (l.distanciaM <= 40 && comparten(l.name, negocio.name));

  const unicos: Lugar[] = [];
  for (const l of cercanos) {
    if (esElNegocio(l)) continue;
    const dup = unicos.find(
      (u) =>
        (dominio(u.website) && dominio(u.website) === dominio(l.website)) ||
        (Math.abs(u.lat - l.lat) < 0.0006 && Math.abs(u.lng - l.lng) < 0.0006 && comparten(u.name, l.name)),
    );
    if (dup) {
      if (!esSitioPropio(dup.website) && esSitioPropio(l.website)) dup.website = l.website;
      dup.facebook ??= l.facebook;
      continue;
    }
    unicos.push({ ...l });
    if (unicos.length > tope) break;
  }
  return unicos;
}

export async function armarGrupo(negocio: NegocioBase, radioM: number, excluidos: Set<string> = new Set()): Promise<ResultadoGrupo> {
  const cercanos = await lugaresCercanos(negocio.lat, negocio.lng, radioM, negocio.familia);
  const unicos = unirFuentes(negocio, cercanos);
  const conSitio = unicos.filter((l) => esSitioPropio(l.website) && !excluidos.has(`${l.source}:${l.sourceId}`));
  return {
    conteoDenue: cercanos.filter((l) => l.source === "denue").length,
    conteoUnicos: unicos.length,
    ediciones: [...new Set(cercanos.map((l) => l.release))].sort(),
    grupo: conSitio.slice(0, CANDIDATOS),
    sinSitioCercanos: unicos.length - conSitio.length,
  };
}
