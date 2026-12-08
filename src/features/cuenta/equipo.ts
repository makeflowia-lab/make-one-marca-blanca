"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirDueno } from "./sesion";

export type Resultado = { ok: boolean; mensaje: string } | null;

// Invitar por correo: esa persona entra con su cuenta (Google en Clerk) y queda en el equipo.
export async function invitar(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirDueno();
  const leido = z
    .object({ correo: z.email({ error: "Escribe un correo válido." }).transform((v) => v.trim().toLowerCase()), rol: z.enum(["operador", "dueno"]) })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return { ok: false, mensaje: leido.error.issues[0]?.message ?? "Revisa los datos." };
  const { correo, rol } = leido.data;
  const [yaMiembro] = await db
    .select({ id: schema.memberships.id })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.organizationId, sesion.organizacionId), eq(schema.memberships.email, correo)))
    .limit(1);
  if (yaMiembro) return { ok: false, mensaje: "Esa persona ya está en el equipo." };
  await db
    .insert(schema.invitations)
    .values({ organizationId: sesion.organizacionId, email: correo, role: rol, invitedBy: sesion.miembroId })
    .onConflictDoUpdate({ target: [schema.invitations.organizationId, schema.invitations.email], set: { role: rol, acceptedAt: null } });
  revalidatePath("/configuracion");
  return { ok: true, mensaje: `Invitación lista: cuando ${correo} entre con esa cuenta de Google, quedará en el equipo.` };
}

export async function cancelarInvitacion(formData: FormData): Promise<void> {
  const sesion = await exigirDueno();
  const id = String(formData.get("invitacionId") ?? "");
  if (!z.uuid().safeParse(id).success) return;
  await db
    .delete(schema.invitations)
    .where(and(eq(schema.invitations.id, id), eq(schema.invitations.organizationId, sesion.organizacionId), isNull(schema.invitations.acceptedAt)));
  revalidatePath("/configuracion");
}

// Quitar a alguien del equipo (no a uno mismo). Su cuenta de Clerk sigue existiendo, pero ya no entra;
// solo mientras el acceso esté abierto vuelve a quedar como operador si entra de nuevo.
export async function quitarMiembro(formData: FormData): Promise<void> {
  const sesion = await exigirDueno();
  const id = String(formData.get("miembroId") ?? "");
  if (!z.uuid().safeParse(id).success || id === sesion.miembroId) return;
  await db.delete(schema.memberships).where(and(eq(schema.memberships.id, id), eq(schema.memberships.organizationId, sesion.organizacionId)));
  revalidatePath("/configuracion");
}
