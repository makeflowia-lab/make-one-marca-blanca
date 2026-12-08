import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { esSitioPropio, lugaresCercanos, unirFuentes, type NegocioBase } from "@/features/analisis/grupo";

// Entorno de "Mi ubicación": los negocios del mismo giro hasta 12 km, ya unidos entre DENUE y
// Overture, para explorar a 3, 6, 9 o 12 km sin volver a consultar. Se marca cuáles ya tienen
// expediente en la organización (para "Analizar este negocio" sin duplicarlos).

export const RADIOS_KM = [3, 6, 9, 12] as const;
const RADIO_MAX_M = 12_000;
// En giros muy densos (restaurantes en una ciudad grande) se recorta a los más cercanos.
const MAX_NEGOCIOS = 600;

export type ExpedienteLigado = { id: string; folio: number };

export type NegocioEntorno = {
  // "fuente:id" del registro en datos abiertos; con eso se analiza.
  id: string;
  nombre: string;
  conSitio: boolean;
  lat: number;
  lng: number;
  distanciaM: number;
  expediente: ExpedienteLigado | null;
};

export const claveLugar = (fuente: string | null, fuenteId: string | null) => (fuente && fuenteId ? `${fuente}:${fuenteId}` : null);

// Negocios de datos abiertos que ya tienen expediente en la organización, por "fuente:id".
export async function expedientesPorLugar(organizacionId: string): Promise<Map<string, ExpedienteLigado>> {
  const filas = await db
    .select({ id: schema.diagnoses.id, folio: schema.diagnoses.folio, fuente: schema.businesses.openDataSource, fuenteId: schema.businesses.openDataId })
    .from(schema.diagnoses)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .where(and(eq(schema.diagnoses.organizationId, organizacionId), isNotNull(schema.businesses.openDataId)));
  const mapa = new Map<string, ExpedienteLigado>();
  for (const f of filas) {
    const clave = claveLugar(f.fuente, f.fuenteId);
    if (clave && !mapa.has(clave)) mapa.set(clave, { id: f.id, folio: f.folio });
  }
  return mapa;
}

export async function negociosDelEntorno(
  organizacionId: string,
  negocio: NegocioBase,
): Promise<{ negocios: NegocioEntorno[]; recortado: boolean; analizados: Map<string, ExpedienteLigado> }> {
  // Se leen a lo más 4 veces los que se muestran (DENUE y Overture repiten negocios) y se deja de unir al pasar
  // del tope: en giros densos ya no se recorre todo el giro a 12 km ni se compara todos contra todos.
  const leer = MAX_NEGOCIOS * 4;
  const [cercanos, analizados] = await Promise.all([lugaresCercanos(negocio.lat, negocio.lng, RADIO_MAX_M, negocio.familia, leer), expedientesPorLugar(organizacionId)]);
  const unicos = unirFuentes(negocio, cercanos, MAX_NEGOCIOS);
  const negocios = unicos.slice(0, MAX_NEGOCIOS).map((l) => {
    const id = `${l.source}:${l.sourceId}`;
    return { id, nombre: l.name, conSitio: esSitioPropio(l.website), lat: l.lat, lng: l.lng, distanciaM: l.distanciaM, expediente: analizados.get(id) ?? null };
  });
  return { negocios, recortado: unicos.length > MAX_NEGOCIOS || cercanos.length >= leer, analizados };
}
