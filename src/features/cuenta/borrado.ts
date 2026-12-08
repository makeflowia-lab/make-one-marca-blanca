import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema, sqlNeon } from "@/db";
import type { Sesion } from "./sesion";

// «Eliminar mi cuenta» (regla del dueño, 9-oct-2026). Make One es una sola cuenta (la organización) con
// varias personas:
// - Quien la registró (el titular: el dueño más antiguo del equipo, el que la fundó al primer ingreso)
//   borra la cuenta completa.
// - Cualquier otra persona (operador o dueño invitado) borra solo su acceso.
// De quién es lo que se borra sale siempre de la sesión, nunca de un dato del navegador.

export async function esTitular(sesion: Sesion): Promise<boolean> {
  if (sesion.rol !== "dueno") return false;
  const [primero] = await db
    .select({ id: schema.memberships.id })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.organizationId, sesion.organizacionId), eq(schema.memberships.role, "dueno")))
    .orderBy(asc(schema.memberships.createdAt), asc(schema.memberships.id))
    .limit(1);
  return primero?.id === sesion.miembroId;
}

// Cuenta completa, en una sola transacción (todo o nada). Con cada expediente se van, por ON DELETE CASCADE,
// su grupo de comparación, revisiones del sitio, capturas, hallazgos, recorridos, notas de la conversación y
// visitas del informe. Los datos abiertos (open_places, zones) y el catálogo de reglas no son de ninguna
// cuenta: se quedan.
export function borradoDeLaCuenta(organizacionId: string) {
  return [
    sqlNeon`DELETE FROM make_one.seo_audits WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.api_usage WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.diagnoses WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.businesses WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.provider_credentials WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.invitations WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.memberships WHERE organization_id = ${organizacionId}`,
    sqlNeon`DELETE FROM make_one.organizations WHERE id = ${organizacionId}`,
  ];
}

// Solo el acceso de una persona: su lugar en el equipo y las invitaciones a su correo (así no vuelve a
// entrar sola). Lo que capturó se queda en el equipo y deja de apuntar a ella (ON DELETE SET NULL).
export function borradoDelAcceso(sesion: Sesion) {
  return [
    sqlNeon`DELETE FROM make_one.invitations WHERE organization_id = ${sesion.organizacionId} AND lower(email) = lower(${sesion.correo ?? ""})`,
    sqlNeon`DELETE FROM make_one.memberships WHERE id = ${sesion.miembroId} AND organization_id = ${sesion.organizacionId}`,
  ];
}
