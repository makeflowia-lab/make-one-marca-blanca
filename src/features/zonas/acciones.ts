"use server";

import { exigirSesion } from "@/features/cuenta/sesion";
import { zonasQueCubren } from "./cargar";

// Qué datos hay cargados en el punto que se ve en el mapa.
export async function estadoZona(lat: number, lng: number) {
  await exigirSesion();
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  return zonasQueCubren(lat, lng);
}

// Borra una zona cargada y sus negocios de Overture (los expedientes ya creados no se tocan).
export async function borrarZona(formData: FormData): Promise<void> {
  const { exigirDuenoDeLaPlataforma } = await import("@/features/cuenta/sesion");
  await exigirDuenoDeLaPlataforma();
  const id = String(formData.get("zonaId") ?? "");
  const { z } = await import("zod");
  if (!z.uuid().safeParse(id).success) return;
  const { db, schema, sqlNeon } = await import("@/db");
  const { eq } = await import("drizzle-orm");
  const [zona] = await db.select().from(schema.zones).where(eq(schema.zones.id, id)).limit(1);
  if (!zona) return;
  await sqlNeon`delete from make_one.open_places where source = ${zona.source} and release = ${zona.release}
    and lat between ${zona.minLat} and ${zona.maxLat} and lng between ${zona.minLng} and ${zona.maxLng}`;
  await db.delete(schema.zones).where(eq(schema.zones.id, id));
  (await import("@/features/datos-abiertos/servicio")).olvidarResumenDatosAbiertos();
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/configuracion");
}
