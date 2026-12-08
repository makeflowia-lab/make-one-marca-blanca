"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { sqlNeon } from "@/db";
import { borradoDeLaCuenta, borradoDelAcceso, esTitular } from "./borrado";
import { confirmacionValida, PALABRA_PARA_ELIMINAR } from "./confirmacion";
import { exigirSesion } from "./sesion";
import { MARCA } from "@/config/marca";

export type ResultadoEliminar = { ok: boolean; mensaje: string } | null;

// «Eliminar mi cuenta» (Configuración): la persona borra ella misma su cuenta, escribiendo una palabra.
// Make One no tiene prueba gratuita ni cobro, así que no hay nada que cancelar antes.
export async function eliminarMiCuenta(_prev: ResultadoEliminar, formData: FormData): Promise<ResultadoEliminar> {
  const sesion = await exigirSesion();
  if (!confirmacionValida(formData.get("palabra"))) return { ok: false, mensaje: `Escribe ${PALABRA_PARA_ELIMINAR} para confirmar.` };
  const { userId } = await auth();
  if (!userId) return { ok: false, mensaje: "Tu sesión terminó. Vuelve a entrar." };

  try {
    const consultas = (await esTitular(sesion)) ? borradoDeLaCuenta(sesion.organizacionId) : borradoDelAcceso(sesion);
    await sqlNeon.transaction(consultas);
  } catch (e) {
    console.error("No se pudo eliminar la cuenta:", e);
    return { ok: false, mensaje: "No se pudo eliminar la cuenta. No se borró nada; intenta de nuevo." };
  }

  // También su inicio de sesión. La instancia de Clerk es solo de Make One. Si esto falla, lo de arriba ya
  // quedó borrado y la persona ya no está en el equipo.
  try {
    const clerk = await clerkClient();
    await clerk.users.deleteUser(userId);
  } catch (e) {
    console.error("La cuenta se borró, pero no su inicio de sesión en Clerk:", e);
    // Se dice tal cual: los datos ya no están, pero el inicio de sesión sigue y se puede pedir que se quite.
    return {
      ok: true,
      mensaje: `Tus datos se eliminaron, pero no se pudo borrar tu inicio de sesión. Escribe a ${MARCA.correoSoporte} para que lo quitemos.`,
    };
  }
  return { ok: true, mensaje: "Tu cuenta se eliminó." };
}
