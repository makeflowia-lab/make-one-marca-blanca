import "server-only";
import { and, desc, eq, gte, sum } from "drizzle-orm";
import { db, schema } from "@/db";
import { diaMexico } from "./uso";

// Uso del mes en curso (hora de México) por servicio y tipo de consulta.
export async function usoDelMes(organizacionId: string) {
  const t = schema.apiUsage;
  const primerDia = `${diaMexico().slice(0, 7)}-01`;
  return db
    .select({
      servicio: t.service,
      sku: t.sku,
      llamadas: sum(t.calls).mapWith(Number),
      costo: sum(t.estimatedCostUsd).mapWith(Number),
    })
    .from(t)
    .where(and(eq(t.organizationId, organizacionId), gte(t.day, primerDia)))
    .groupBy(t.service, t.sku)
    .orderBy(desc(sum(t.calls)));
}


// Lo que necesita el panel "Uso del mes" del tablero.
export async function usoParaPanel(organizacionId: string) {
  const t = schema.apiUsage;
  const hoyUtc = new Date().toISOString().slice(0, 10);
  const [uso, [nav]] = await Promise.all([
    usoDelMes(organizacionId),
    db
      .select({ segundos: sum(t.calls).mapWith(Number) })
      .from(t)
      .where(and(eq(t.organizationId, organizacionId), eq(t.service, "cloudflare_browser_run"), eq(t.sku, "segundos"), eq(t.day, hoyUtc))),
  ]);
  const costoMes = uso.reduce((a, u) => a + (u.costo ?? 0), 0);
  const modeloUsd = uso.filter((u) => u.servicio === "modelo_lenguaje").reduce((a, u) => a + (u.costo ?? 0), 0);
  return { costoMes, modeloUsd, navegadorSegundosHoy: nav?.segundos ?? 0 };
}
