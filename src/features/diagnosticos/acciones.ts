"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirSesion } from "@/features/cuenta/sesion";
import { familia as familiaDeClave, legible } from "@/features/giros/familias";

export type EstadoNuevo = { error: string } | null;

// Acepta "clinicax.mx" y le pone https://; rechaza lo que no sea una dirección web.
const sitioWeb = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
  .refine((v) => {
    if (!v) return true;
    try {
      return new URL(v).hostname.includes(".");
    } catch {
      return false;
    }
  }, "El sitio web no parece una dirección válida.");

const Comun = {
  sitioWeb,
  busqueda: z.string().trim().min(3, "Escribe cómo lo buscaría un cliente.").max(120),
  radio: z.enum(["1000", "3000"], { error: "Elige un radio de 1 o 3 km." }).default("3000"),
};

// Dos caminos, como en el prototipo: confirmar un negocio encontrado en datos abiertos, o capturarlo
// a mano cuando no aparece (con su giro y su punto en el mapa, para poder armar el grupo).
// sitioModo: "registrado" (usar el que registra la fuente), "ninguno" (no tiene; si el registrado no
// abre se guarda aparte para el hallazgo) u "otro" (el que escribe el operador en sitioWeb).
const DesdeDatos = z.object({ lugarId: z.uuid(), sitioModo: z.enum(["registrado", "ninguno", "otro"]).optional(), ...Comun });
const AMano = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del negocio.").max(160),
  ciudad: z.string().trim().max(120).default(""),
  giro: z.string().trim().min(2, "Elige el giro del negocio.").max(80),
  giroOtro: z.string().trim().max(120).default(""),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  ...Comun,
});

export async function crearDiagnostico(_prev: EstadoNuevo, formData: FormData): Promise<EstadoNuevo> {
  const sesion = await exigirSesion();
  const datos = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")));

  let negocio: typeof schema.businesses.$inferInsert;
  let comun: { sitioWeb: string; busqueda: string; radio: "1000" | "3000" };
  if (datos.lugarId) {
    const leido = DesdeDatos.safeParse(datos);
    if (!leido.success) return { error: leido.error.issues[0]?.message ?? "Revisa los datos." };
    const [lugar] = await db.select().from(schema.openPlaces).where(eq(schema.openPlaces.id, leido.data.lugarId)).limit(1);
    if (!lugar) return { error: "Ese negocio ya no está en los datos abiertos. Búscalo de nuevo." };
    comun = leido.data;
    const modo = leido.data.sitioModo;
    if (modo === "otro" && !leido.data.sitioWeb) return { error: "Escribe la dirección de su página." };
    const sitio = modo === "ninguno" ? null : modo === "otro" ? leido.data.sitioWeb : leido.data.sitioWeb || lugar.website;
    negocio = {
      organizationId: sesion.organizacionId,
      name: lugar.name,
      vertical: lugar.familia ?? lugar.category,
      giroLabel: lugar.source === "denue" ? lugar.activity : (familiaDeClave(lugar.familia)?.singular ?? legible(lugar.activity)),
      city: lugar.municipality,
      website: sitio || null,
      websiteRegistrado: modo === "ninguno" ? lugar.website : null,
      openDataSource: lugar.source,
      openDataId: lugar.sourceId,
      lat: lugar.lat,
      lng: lugar.lng,
      createdBy: sesion.miembroId,
    };
  } else {
    const leido = AMano.safeParse(datos);
    if (!leido.success) return { error: leido.error.issues[0]?.message ?? "Revisa los datos." };
    comun = leido.data;
    const conocida = familiaDeClave(leido.data.giro);
    if (!conocida && !leido.data.giroOtro) return { error: "Escribe el giro del negocio." };
    negocio = {
      organizationId: sesion.organizacionId,
      name: leido.data.nombre,
      vertical: conocida?.clave ?? `otro:${leido.data.giroOtro.toLowerCase()}`,
      giroLabel: conocida?.singular ?? leido.data.giroOtro,
      city: leido.data.ciudad || null,
      website: leido.data.sitioWeb || null,
      lat: leido.data.lat ?? null,
      lng: leido.data.lng ?? null,
      createdBy: sesion.miembroId,
    };
  }

  // neon-http no tiene transacciones interactivas: los ids se generan aquí y ambos insert van en un batch atómico.
  const negocioId = randomUUID();
  const diagnosticoId = randomUUID();
  await db.batch([
    db.insert(schema.businesses).values({ ...negocio, id: negocioId }),
    db.insert(schema.diagnoses).values({
      id: diagnosticoId,
      organizationId: sesion.organizacionId,
      businessId: negocioId,
      customerQuery: comun.busqueda,
      radiusM: Number(comun.radio),
      createdBy: sesion.miembroId,
    }),
  ]);

  revalidatePath("/tablero");
  revalidatePath("/expedientes");
  redirect(`/expedientes/${diagnosticoId}?pestana=resumen`);
}
