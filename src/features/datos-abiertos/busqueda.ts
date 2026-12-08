"use server";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { exigirSesion } from "@/features/cuenta/sesion";
import { familia as familiaDeClave, legible, nombresDe } from "@/features/giros/familias";
import { zonasQueCubren } from "@/features/zonas/cargar";
import { ubicarLugar } from "@/features/zonas/geocodificar";
import { normalizar } from "@/shared/lib/texto";
import { comprobarSitio } from "@/features/analisis/sitio";

export type Candidato = {
  id: string;
  fuente: string;
  nombre: string;
  direccion: string | null;
  municipio: string | null;
  giro: string;
  busquedas: string[];
  sitioWeb: string | null;
  distanciaKm: number | null;
  lat: number;
  lng: number;
};

export type ResultadoBusqueda = {
  candidatos: Candidato[];
  // Dónde se buscó y si esa zona ya tiene Overture cargado (si no, la pantalla la carga y repite).
  centro: { lat: number; lng: number; nombre: string | null };
  cubierta: boolean;
  zonas: { fuente: string; nombre: string; edicion: string }[];
};

// Palabras que no distinguen a un negocio de otro: cuentan para ordenar, no para encontrar.
const COMUNES = new Set(["clinica", "consultorio", "centro", "servicios", "servicio", "grupo", "casa", "the", "and", "dra", "dr", "del", "los", "las", "san", "santa"]);

// Búsqueda global: cualquier giro, en cualquier lugar. "Veterinaria Mendoza, Tuxtla" busca el nombre
// cerca del lugar escrito (ubicado en el mapa del mundo); sin lugar, cerca del centro del mapa (la
// ubicación del operador). Tolera nombres incompletos: ordena por palabras que coinciden, parecido y
// cercanía, y siempre devuelve lo más parecido que haya.
export async function buscarNegocio(texto: string, centroMapa: { lat: number; lng: number }): Promise<ResultadoBusqueda> {
  await exigirSesion();
  const [parteNombre, ...resto] = String(texto ?? "").slice(0, 160).split(",");
  const parteLugar = resto.join(",").trim();
  const nombre = normalizar(parteNombre);
  const palabras = [...new Set(nombre.split(" ").filter((p) => p.length >= 3))].slice(0, 8);

  // Dónde buscar: el lugar escrito (si lo hay) o el centro del mapa.
  let centro = { lat: Number(centroMapa?.lat), lng: Number(centroMapa?.lng), nombre: null as string | null };
  if (parteLugar) {
    const ubicado = await ubicarLugar(parteLugar, Number.isFinite(centro.lat) ? centro : undefined);
    if (ubicado) centro = ubicado;
  }
  const hayCentro = Number.isFinite(centro.lat) && Number.isFinite(centro.lng);
  const zonas = hayCentro ? await zonasQueCubren(centro.lat, centro.lng) : [];
  const cubierta = zonas.some((z) => z.fuente === "overture");
  if (!palabras.length) return { candidatos: [], centro, cubierta, zonas };

  const distintivas = palabras.filter((p) => !COMUNES.has(p));
  const filtro = (distintivas.length ? distintivas : palabras).map((p) => sql`name_norm like ${"%" + p + "%"}`);
  const conLugar = sql`(name_norm || ' ' || translate(lower(coalesce(municipality, '')), 'áéíóúüñ', 'aeiouun'))`;
  const aciertos = sql.join(
    palabras.map((p) => sql`(case when ${conLugar} like ${"%" + p + "%"} then 1 else 0 end)`),
    sql` + `,
  );
  const distancia = hayCentro
    ? sql`6371 * 2 * asin(sqrt(power(sin(radians(lat - ${centro.lat}) / 2), 2) + cos(radians(${centro.lat})) * cos(radians(lat)) * power(sin(radians(lng - ${centro.lng}) / 2), 2)))`
    : sql`null::float`;

  const filas = await db.execute<{
    id: string;
    source: string;
    release: string;
    name: string;
    address: string | null;
    municipality: string | null;
    activity: string | null;
    familia: string | null;
    category: string;
    website: string | null;
    lat: number;
    lng: number;
    km: number | null;
  }>(sql`
    select id, source, release, name, address, municipality, activity, familia, category, website, lat, lng, ${distancia} as km
    from make_one.open_places
    where (${sql.join(filtro, sql` or `)})
    order by (${aciertos}) desc,
      (case when ${distancia} < 60 then 0 else 1 end),
      similarity(name_norm, ${nombre}) desc,
      ${distancia} asc nulls last
    limit 12`);

  return {
    centro,
    cubierta,
    zonas,
    candidatos: filas.rows.map((f) => ({
      id: f.id,
      fuente: f.source === "denue" ? `INEGI · ${f.release}` : f.release,
      nombre: f.name,
      direccion: f.address,
      municipio: f.municipality,
      giro: f.source === "denue" ? (f.activity ?? "") : (familiaDeClave(f.familia)?.singular ?? f.activity ?? legible(f.category.split(":")[1])),
      busquedas: nombresDe(f.familia, f.activity).busquedas,
      sitioWeb: f.website,
      distanciaKm: f.km === null ? null : Math.round(Number(f.km) * 10) / 10,
      lat: Number(f.lat),
      lng: Number(f.lng),
    })),
  };
}

// Prueba en vivo el sitio que registran los datos abiertos (muchos ya no existen).
export async function comprobarSitioWeb(url: string) {
  await exigirSesion();
  if (!url || url.length > 300) return { abre: false, motivo: "Sin dirección." };
  return comprobarSitio(url);
}
