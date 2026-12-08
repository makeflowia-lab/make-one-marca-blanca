import "server-only";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

// El día contable es el de Tuxtla (hora del centro de México), no el UTC del servidor.
export function diaMexico(fecha = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(fecha);
}

// Día UTC: el que usan los proveedores que cuentan por mes UTC (CARTO).
export function diaUtc(fecha = new Date()): string {
  return fecha.toISOString().slice(0, 10);
}

// Aparta un lugar del tope diario de un servicio (p. ej. los correos que salen del Gmail de la
// empresa). La suma y la lectura van en una sola sentencia, así dos peticiones a la vez no se quedan
// las dos con el último lugar. Si ya no cabía, se devuelve el lugar y responde false.
export async function reservarUso(organizacionId: string, servicio: string, sku: string, tope: number, dia = diaMexico()): Promise<boolean> {
  const t = schema.apiUsage;
  const [fila] = await db
    .insert(t)
    .values({ organizationId: organizacionId, service: servicio, sku, day: dia, calls: 1, estimatedCostUsd: "0" })
    .onConflictDoUpdate({ target: [t.organizationId, t.service, t.sku, t.day], set: { calls: sql`${t.calls} + excluded.calls` } })
    .returning({ llamadas: t.calls });
  if ((fila?.llamadas ?? 0) <= tope) return true;
  await liberarUso(organizacionId, servicio, sku, dia);
  return false;
}

// Devuelve un lugar apartado con reservarUso (lo que no llegó a salir no cuenta).
export async function liberarUso(organizacionId: string, servicio: string, sku: string, dia: string) {
  await registrarUso(organizacionId, servicio, sku, 0, -1, dia);
}

// Suma llamadas a un servicio externo con su costo estimado (0 si cae en capa gratuita).
export async function registrarUso(
  organizacionId: string,
  servicio: string,
  sku: string,
  costoUsd = 0,
  llamadas = 1,
  dia = diaMexico(),
) {
  const t = schema.apiUsage;
  await db
    .insert(t)
    .values({ organizationId: organizacionId, service: servicio, sku, day: dia, calls: llamadas, estimatedCostUsd: costoUsd.toFixed(4) })
    .onConflictDoUpdate({
      target: [t.organizationId, t.service, t.sku, t.day],
      set: {
        calls: sql`${t.calls} + excluded.calls`,
        estimatedCostUsd: sql`${t.estimatedCostUsd} + excluded.estimated_cost_usd`,
      },
    });
}
