"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirDueno } from "@/features/cuenta/sesion";
import { PRESUPUESTO_MAXIMO, PRESUPUESTO_MINIMO } from "./limites";

export type EstadoPresupuesto = { ok: boolean; mensaje: string } | null;

const Presupuesto = z.coerce
  .number({ error: "Escribe un número." })
  .int("Sin decimales.")
  .min(PRESUPUESTO_MINIMO, `Mínimo ${PRESUPUESTO_MINIMO.toLocaleString("es-MX")}.`)
  .max(PRESUPUESTO_MAXIMO, `Máximo ${PRESUPUESTO_MAXIMO.toLocaleString("es-MX")}: el resto queda para otros proyectos de la cuenta.`);

export async function guardarPresupuestoMapa(_prev: EstadoPresupuesto, formData: FormData): Promise<EstadoPresupuesto> {
  const sesion = await exigirDueno();
  const limpio = String(formData.get("presupuesto") ?? "").replace(/[\s,._]/g, "");
  const leido = Presupuesto.safeParse(limpio);
  if (!leido.success) return { ok: false, mensaje: leido.error.issues[0]?.message ?? "Revisa el número." };
  await db
    .update(schema.organizations)
    .set({ mapTileBudget: leido.data })
    .where(eq(schema.organizations.id, sesion.organizacionId));
  revalidatePath("/configuracion");
  revalidatePath("/costos");
  revalidatePath("/tablero");
  return { ok: true, mensaje: `Presupuesto: ${leido.data.toLocaleString("es-MX")} tiles al mes.` };
}
