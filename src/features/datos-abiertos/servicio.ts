import "server-only";
import { count, desc } from "drizzle-orm";
import { db, schema } from "@/db";

type Resumen = { fuente: string; edicion: string; total: number }[];

// Qué ediciones de datos abiertos hay cargadas y cuántos registros tiene cada una.
// Cuenta toda la tabla de negocios abiertos (cientos de miles de renglones), así que el resultado se guarda
// 2 minutos en memoria (auditoría 1-nov-2026): Configuración y cada diagnóstico nuevo ya no recorren la tabla
// en cada visita. Cargar o borrar una zona lo olvida en el momento (olvidarResumenDatosAbiertos).
const VIGENCIA_MS = 2 * 60_000;
let copia: { hasta: number; datos: Promise<Resumen> } | null = null;

export function olvidarResumenDatosAbiertos() {
  copia = null;
}

export async function resumenDatosAbiertos(): Promise<Resumen> {
  if (copia && copia.hasta > Date.now()) return copia.datos;
  const t = schema.openPlaces;
  const datos = db
    .select({ fuente: t.source, edicion: t.release, total: count() })
    .from(t)
    .groupBy(t.source, t.release)
    .orderBy(t.source, desc(t.release)) as Promise<Resumen>;
  const esta = { hasta: Date.now() + VIGENCIA_MS, datos };
  copia = esta;
  datos.catch(() => {
    if (copia === esta) copia = null;
  });
  return datos;
}
