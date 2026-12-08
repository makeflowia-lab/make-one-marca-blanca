import "server-only";
import { and, eq, gte, sum } from "drizzle-orm";
import { db, schema } from "@/db";
import { diaUtc, registrarUso } from "@/features/costos/uso";
import { clasificar, type EstadoMapa } from "./limites";

export const SERVICIO_CARTO = "carto_basemaps";
export const SKU_TILES = "tiles";

export type PresupuestoMapa = { usados: number; presupuesto: number; porcentaje: number; estado: EstadoMapa };

export async function estadoPresupuestoMapa(organizacionId: string): Promise<PresupuestoMapa> {
  const t = schema.apiUsage;
  const primerDiaUtc = `${diaUtc().slice(0, 7)}-01`;
  const [[org], [uso]] = await Promise.all([
    db
      .select({ presupuesto: schema.organizations.mapTileBudget })
      .from(schema.organizations)
      .where(eq(schema.organizations.id, organizacionId))
      .limit(1),
    db
      .select({ usados: sum(t.calls).mapWith(Number) })
      .from(t)
      .where(and(eq(t.organizationId, organizacionId), eq(t.service, SERVICIO_CARTO), eq(t.sku, SKU_TILES), gte(t.day, primerDiaUtc))),
  ]);
  const presupuesto = org?.presupuesto ?? 0;
  const usados = uso?.usados ?? 0;
  return {
    usados,
    presupuesto,
    porcentaje: presupuesto ? Math.min(100, Math.round((usados / presupuesto) * 1000) / 10) : 100,
    estado: clasificar(usados, presupuesto),
  };
}

export async function registrarTiles(organizacionId: string, tiles: number) {
  await registrarUso(organizacionId, SERVICIO_CARTO, SKU_TILES, 0, tiles, diaUtc());
}
