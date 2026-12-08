"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirSesion } from "@/features/cuenta/sesion";
import { familia as familiaDeClave, legible } from "@/features/giros/familias";
import { esSitioPropio } from "@/features/analisis/grupo";
import { analisisEnCurso, iniciarAnalisis } from "@/features/analisis/iniciar";

export type EstadoEntorno = { error: string } | null;

const RADIOS_M = [3000, 6000, 9000, 12000];

// "Analizar este negocio" desde Mi ubicación: un negocio cercano pasa a ser el principal de un
// expediente nuevo, con su propio entorno y el mismo análisis, ligado al expediente de origen.
// Si ya tiene expediente en la organización, se abre ese en lugar de duplicarlo.
const PedidoCercano = z.object({ origenId: z.uuid(), lugar: z.string().regex(/^(denue|overture):.{1,200}$/, "Negocio inválido.") });

export async function analizarNegocioCercano(_prev: EstadoEntorno, formData: FormData): Promise<EstadoEntorno> {
  const sesion = await exigirSesion();
  const leido = PedidoCercano.safeParse({ origenId: formData.get("origenId"), lugar: formData.get("lugar") });
  if (!leido.success) return { error: leido.error.issues[0]?.message ?? "Datos inválidos." };
  const [fuente, ...resto] = leido.data.lugar.split(":");
  const fuenteId = resto.join(":");

  const [o] = await db
    .select({ d: schema.diagnoses, b: schema.businesses })
    .from(schema.diagnoses)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .where(and(eq(schema.diagnoses.id, leido.data.origenId), eq(schema.diagnoses.organizationId, sesion.organizacionId)))
    .limit(1);
  if (!o) return { error: "Expediente no encontrado." };
  if (!o.d.analysis.terminado) return { error: "Primero termina el análisis de este expediente." };

  const [ya] = await db
    .select({ id: schema.diagnoses.id })
    .from(schema.diagnoses)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .where(and(eq(schema.diagnoses.organizationId, sesion.organizacionId), eq(schema.businesses.openDataSource, fuente), eq(schema.businesses.openDataId, fuenteId)))
    .limit(1);
  if (ya) redirect(`/expedientes/${ya.id}?pestana=resumen`);

  const [lugar] = await db
    .select()
    .from(schema.openPlaces)
    .where(and(eq(schema.openPlaces.source, fuente), eq(schema.openPlaces.sourceId, fuenteId)))
    .limit(1);
  if (!lugar || lugar.lat === null || lugar.lng === null) return { error: "Ese negocio ya no está en los datos abiertos." };

  const negocioId = randomUUID();
  const diagnosticoId = randomUUID();
  await db.batch([
    db.insert(schema.businesses).values({
      id: negocioId,
      organizationId: sesion.organizacionId,
      name: lugar.name,
      vertical: lugar.familia ?? o.b.vertical,
      giroLabel: lugar.source === "denue" ? lugar.activity : (familiaDeClave(lugar.familia)?.singular ?? legible(lugar.activity)),
      city: lugar.municipality ?? o.b.city,
      // Redes y directorios no son su página; si la registrada ya no abre, el análisis lo dice (SIT-01).
      website: esSitioPropio(lugar.website) ? lugar.website : null,
      openDataSource: lugar.source,
      openDataId: lugar.sourceId,
      lat: lugar.lat,
      lng: lugar.lng,
      createdBy: sesion.miembroId,
    }),
    db.insert(schema.diagnoses).values({
      id: diagnosticoId,
      organizationId: sesion.organizacionId,
      businessId: negocioId,
      customerQuery: o.d.customerQuery,
      radiusM: o.d.radiusM,
      origenId: o.d.id,
      createdBy: sesion.miembroId,
    }),
  ]);
  await iniciarAnalisis(sesion.organizacionId, diagnosticoId);

  revalidatePath("/tablero");
  revalidatePath("/expedientes");
  revalidatePath(`/expedientes/${o.d.id}`);
  redirect(`/expedientes/${diagnosticoId}?pestana=resumen`);
}

// "Analizar con N km": el radio explorado en Mi ubicación también cambia el del análisis. Vuelve a correrlo
// (cambian el conteo del giro y los candidatos del grupo) y reinicia la revisión de hallazgos.
const PedidoRadio = z.object({ diagnosticoId: z.uuid(), radio: z.coerce.number().refine((r) => RADIOS_M.includes(r), "Elige 3, 6, 9 o 12 km.") });

export async function cambiarRadioAnalisis(_prev: EstadoEntorno, formData: FormData): Promise<EstadoEntorno> {
  const sesion = await exigirSesion();
  const leido = PedidoRadio.safeParse({ diagnosticoId: formData.get("diagnosticoId"), radio: formData.get("radio") });
  if (!leido.success) return { error: leido.error.issues[0]?.message ?? "Datos inválidos." };
  const [d] = await db
    .select({ status: schema.diagnoses.status, analysis: schema.diagnoses.analysis })
    .from(schema.diagnoses)
    .where(
      and(
        eq(schema.diagnoses.id, leido.data.diagnosticoId),
        eq(schema.diagnoses.organizationId, sesion.organizacionId),
        inArray(schema.diagnoses.status, ["borrador", "en_revision"]),
      ),
    )
    .limit(1);
  if (!d) return { error: "Solo se vuelve a analizar un expediente en borrador o en revisión." };
  if (analisisEnCurso(d.analysis)) return { error: "Ya hay un análisis en curso." };

  await db.update(schema.diagnoses).set({ radiusM: leido.data.radio }).where(eq(schema.diagnoses.id, leido.data.diagnosticoId));
  await iniciarAnalisis(sesion.organizacionId, leido.data.diagnosticoId);
  revalidatePath(`/expedientes/${leido.data.diagnosticoId}`);
  redirect(`/expedientes/${leido.data.diagnosticoId}?pestana=resumen`);
}
