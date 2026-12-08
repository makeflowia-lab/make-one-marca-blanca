"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirDueno } from "@/features/cuenta/sesion";
import { proveedorPorId } from "./catalogo";
import { probar } from "./pruebas";
import { borrarCredencial, guardarCredencial, leerCredencial, registrarPrueba } from "./servicio";

export type EstadoFormulario = { ok: boolean; mensaje: string } | null;

const valorCampo = z.string().trim().max(600, "Demasiado largo para ser una llave.");

export async function guardarProveedor(_prev: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const sesion = await exigirDueno();
  const proveedor = proveedorPorId(String(formData.get("proveedor") ?? ""));
  if (!proveedor) return { ok: false, mensaje: "Proveedor desconocido." };

  // Un campo secreto vacío conserva el valor guardado: así se cambia el modelo sin volver a pegar la llave.
  const previos = (await leerCredencial(sesion.organizacionId, proveedor.id)) ?? {};
  const valores: Record<string, string> = {};
  for (const campo of proveedor.campos) {
    const leido = valorCampo.safeParse(formData.get(campo.clave) ?? "");
    if (!leido.success) return { ok: false, mensaje: `${campo.etiqueta}: ${leido.error.issues[0]?.message}` };
    const valor = leido.data || (campo.secreto ? (previos[campo.clave] ?? "") : "");
    if (!valor && !campo.opcional) return { ok: false, mensaje: `Falta ${campo.etiqueta}.` };
    if (campo.opciones && valor && !campo.opciones.some((o) => o.valor === valor)) {
      return { ok: false, mensaje: `${campo.etiqueta}: opción no válida.` };
    }
    if (valor) valores[campo.clave] = valor;
  }

  await guardarCredencial(sesion.organizacionId, sesion.miembroId, proveedor.id, valores);

  let resultado: EstadoFormulario = { ok: true, mensaje: "Guardada y cifrada." };
  if (proveedor.prueba) {
    const prueba = await probar(proveedor.id, valores);
    await registrarPrueba(sesion.organizacionId, proveedor.id, prueba.ok, prueba.mensaje);
    resultado = { ok: prueba.ok, mensaje: `Guardada. ${prueba.mensaje}` };
  }
  revalidatePath("/configuracion");
  revalidatePath("/tablero");
  return resultado;
}

export async function quitarProveedor(formData: FormData): Promise<void> {
  const sesion = await exigirDueno();
  const proveedor = proveedorPorId(String(formData.get("proveedor") ?? ""));
  if (!proveedor) return;
  await borrarCredencial(sesion.organizacionId, proveedor.id);
  revalidatePath("/configuracion");
  revalidatePath("/tablero");
}
