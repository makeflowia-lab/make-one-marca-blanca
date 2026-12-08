"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { elegirInvitacion } from "./sesion";

// /sin-acceso: la persona tiene invitaciones de varias organizaciones y elige a cuál entra.
// Solo acepta una invitación de SU correo (se toma de la sesión en elegirInvitacion).
export async function elegirEquipo(formData: FormData): Promise<void> {
  const id = String(formData.get("invitacionId") ?? "");
  if (!z.uuid().safeParse(id).success) redirect("/sin-acceso");
  const entro = await elegirInvitacion(id);
  redirect(entro ? "/tablero" : "/sin-acceso");
}
