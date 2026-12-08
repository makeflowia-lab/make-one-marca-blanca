"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirDueno, exigirSesion } from "@/features/cuenta/sesion";

export type Resultado = { ok: boolean; mensaje: string } | null;

// Toda acción verifica que el expediente sea de la organización de quien la hace.
async function expedienteDe(organizacionId: string, diagnosticoId: string) {
  const [d] = await db
    .select()
    .from(schema.diagnoses)
    .where(and(eq(schema.diagnoses.id, diagnosticoId), eq(schema.diagnoses.organizationId, organizacionId)))
    .limit(1);
  if (!d) throw new Error("Expediente no encontrado.");
  return d;
}

const refrescar = (id: string) => {
  revalidatePath(`/expedientes/${id}`);
  revalidatePath("/tablero");
  revalidatePath("/expedientes");
};

// Aprobar, ocultar o devolver a revisión un hallazgo; opcionalmente con texto editado.
export async function revisarHallazgo(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const leido = z
    .object({
      hallazgoId: z.uuid(),
      accion: z.enum(["aprobar", "ocultar", "restaurar"]),
      texto: z.string().trim().max(400).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return;
  const [h] = await db.select().from(schema.findings).where(eq(schema.findings.id, leido.data.hallazgoId)).limit(1);
  if (!h) return;
  const d = await expedienteDe(sesion.organizacionId, h.diagnosisId);
  if (!["en_revision", "borrador"].includes(d.status)) return;
  const estado = leido.data.accion === "aprobar" ? "aprobado" : leido.data.accion === "ocultar" ? "descartado" : "detectado";
  await db
    .update(schema.findings)
    .set({ status: estado, approvedText: leido.data.texto ? leido.data.texto : h.approvedText })
    .where(eq(schema.findings.id, h.id));
  refrescar(h.diagnosisId);
}

export async function excluirCompetidor(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const leido = z.object({ competidorId: z.uuid(), razon: z.string().trim().min(3).max(200) }).safeParse(Object.fromEntries(formData));
  if (!leido.success) return;
  const [c] = await db.select().from(schema.diagnosisCompetitors).where(eq(schema.diagnosisCompetitors.id, leido.data.competidorId)).limit(1);
  if (!c) return;
  await expedienteDe(sesion.organizacionId, c.diagnosisId);
  await db.update(schema.diagnosisCompetitors).set({ excluded: true, exclusionReason: leido.data.razon }).where(eq(schema.diagnosisCompetitors.id, c.id));
  refrescar(c.diagnosisId);
}

export async function restaurarCompetidor(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const id = String(formData.get("competidorId") ?? "");
  if (!z.uuid().safeParse(id).success) return;
  const [c] = await db.select().from(schema.diagnosisCompetitors).where(eq(schema.diagnosisCompetitors.id, id)).limit(1);
  if (!c) return;
  await expedienteDe(sesion.organizacionId, c.diagnosisId);
  await db.update(schema.diagnosisCompetitors).set({ excluded: false, exclusionReason: null }).where(eq(schema.diagnosisCompetitors.id, c.id));
  refrescar(c.diagnosisId);
}

// Un competidor que nombra el dueño: queda marcado como tal y entra en el siguiente análisis.
export async function agregarCompetidor(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirSesion();
  const leido = z
    .object({
      diagnosticoId: z.uuid(),
      nombre: z.string().trim().min(2, "Escribe el nombre.").max(160),
      sitio: z
        .string()
        .trim()
        .min(4, "Escribe su sitio web.")
        .max(300)
        .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
        .refine((v) => {
          try {
            return new URL(v).hostname.includes(".");
          } catch {
            return false;
          }
        }, "El sitio no parece una dirección válida."),
    })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return { ok: false, mensaje: leido.error.issues[0]?.message ?? "Revisa los datos." };
  await expedienteDe(sesion.organizacionId, leido.data.diagnosticoId);
  await db.insert(schema.diagnosisCompetitors).values({
    diagnosisId: leido.data.diagnosticoId,
    origin: "dueno",
    name: leido.data.nombre,
    website: leido.data.sitio,
  });
  refrescar(leido.data.diagnosticoId);
  return { ok: true, mensaje: "Agregado. Entra en el siguiente análisis." };
}

// Publicar: todos los hallazgos revisados (aprobados u ocultos) y al menos uno aprobado.
export async function publicarInforme(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirSesion();
  const id = String(formData.get("diagnosticoId") ?? "");
  if (!z.uuid().safeParse(id).success) return { ok: false, mensaje: "Expediente inválido." };
  const d = await expedienteDe(sesion.organizacionId, id);
  if (d.status !== "en_revision") return { ok: false, mensaje: "Primero corre el análisis." };
  const hallazgos = await db.select({ status: schema.findings.status }).from(schema.findings).where(eq(schema.findings.diagnosisId, id));
  const pendientes = hallazgos.filter((h) => h.status === "detectado").length;
  if (pendientes) return { ok: false, mensaje: `Faltan ${pendientes} hallazgos por revisar: nada llega al dueño sin aprobación.` };
  if (!hallazgos.some((h) => h.status === "aprobado")) return { ok: false, mensaje: "Aprueba al menos un hallazgo." };
  await db
    .update(schema.diagnoses)
    .set({
      status: "publicado",
      shareToken: d.shareToken ?? randomBytes(18).toString("base64url"),
      approvedBy: sesion.miembroId,
      approvedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(schema.diagnoses.id, id));
  refrescar(id);
  return { ok: true, mensaje: "Informe publicado." };
}

// Volver a revisión (despublica: el enlace deja de abrir) o cerrar el expediente.
export async function cambiarEstado(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const leido = z.object({ diagnosticoId: z.uuid(), estado: z.enum(["en_revision", "cerrado", "publicado"]) }).safeParse(Object.fromEntries(formData));
  if (!leido.success) return;
  const d = await expedienteDe(sesion.organizacionId, leido.data.diagnosticoId);
  const permitido =
    (leido.data.estado === "en_revision" && d.status === "publicado") ||
    (leido.data.estado === "cerrado" && ["publicado", "en_revision", "borrador"].includes(d.status)) ||
    (leido.data.estado === "publicado" && d.status === "cerrado" && d.shareToken);
  if (!permitido) return;
  await db.update(schema.diagnoses).set({ status: leido.data.estado, updatedAt: new Date() }).where(eq(schema.diagnoses.id, d.id));
  refrescar(d.id);
}

export async function guardarConversacion(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirSesion();
  const leido = z
    .object({
      diagnosticoId: z.uuid(),
      notas: z.string().trim().max(4000).default(""),
      pacientes: z.string().trim().max(500).default(""),
      whatsapp: z.string().trim().max(500).default(""),
      acceso: z.string().trim().max(500).default(""),
      siguientePaso: z.string().trim().max(200).default(""),
    })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return { ok: false, mensaje: "Revisa los datos." };
  const v = leido.data;
  if (!v.notas && !v.pacientes && !v.whatsapp && !v.acceso && !v.siguientePaso) return { ok: false, mensaje: "No hay nada que guardar." };
  await expedienteDe(sesion.organizacionId, v.diagnosticoId);
  await db.insert(schema.conversations).values({
    diagnosisId: v.diagnosticoId,
    authorId: sesion.miembroId,
    notes: v.notas || null,
    ownerAnswers: Object.fromEntries(Object.entries({ pacientes: v.pacientes, whatsapp: v.whatsapp, acceso: v.acceso }).filter(([, x]) => x)),
    nextStep: v.siguientePaso || null,
  });
  refrescar(v.diagnosticoId);
  return { ok: true, mensaje: "Guardado." };
}

export async function guardarDemo(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirSesion();
  const leido = z
    .object({ diagnosticoId: z.uuid(), demo: z.union([z.literal(""), z.url({ error: "Pega un enlace completo (https://…)." })]) })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return { ok: false, mensaje: leido.error.issues[0]?.message ?? "Revisa el enlace." };
  await expedienteDe(sesion.organizacionId, leido.data.diagnosticoId);
  await db.update(schema.diagnoses).set({ demoUrl: leido.data.demo || null }).where(eq(schema.diagnoses.id, leido.data.diagnosticoId));
  refrescar(leido.data.diagnosticoId);
  return { ok: true, mensaje: leido.data.demo ? "Demo enlazada en la propuesta." : "Demo quitada." };
}

// Datos de tu empresa que salen en la propuesta de cada informe.
export async function guardarAjustes(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirDueno();
  const whatsapp = String(formData.get("whatsapp") ?? "").replace(/\D/g, "");
  if (whatsapp && !(whatsapp.length === 10 || whatsapp.length === 12 || whatsapp.length === 13)) {
    return { ok: false, mensaje: "Escribe el WhatsApp a 10 dígitos (o con 52 al inicio)." };
  }
  const numero = whatsapp.length === 10 ? `52${whatsapp}` : whatsapp;
  const [org] = await db.select({ settings: schema.organizations.settings }).from(schema.organizations).where(eq(schema.organizations.id, sesion.organizacionId));
  await db
    .update(schema.organizations)
    .set({ settings: { ...(org?.settings ?? {}), whatsappContacto: numero || undefined } })
    .where(eq(schema.organizations.id, sesion.organizacionId));
  revalidatePath("/configuracion");
  return { ok: true, mensaje: numero ? `WhatsApp de la propuesta: +${numero}` : "WhatsApp quitado de la propuesta." };
}

// Corrige el sitio del negocio (el registrado en el DENUE puede estar viejo). Aplica al volver a analizar.
export async function actualizarSitioWeb(_prev: Resultado, formData: FormData): Promise<Resultado> {
  const sesion = await exigirSesion();
  const leido = z
    .object({
      diagnosticoId: z.uuid(),
      sitioWeb: z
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
        }, "El sitio no parece una dirección válida."),
    })
    .safeParse(Object.fromEntries(formData));
  if (!leido.success) return { ok: false, mensaje: leido.error.issues[0]?.message ?? "Revisa el sitio." };
  const d = await expedienteDe(sesion.organizacionId, leido.data.diagnosticoId);
  if (!["borrador", "en_revision"].includes(d.status)) return { ok: false, mensaje: "Solo se corrige antes de publicar." };
  await db.update(schema.businesses).set({ website: leido.data.sitioWeb || null, updatedAt: new Date() }).where(eq(schema.businesses.id, d.businessId));
  refrescar(d.id);
  return { ok: true, mensaje: "Sitio actualizado. Vuelve a correr el análisis." };
}

// ¿Este expediente ya se publicó alguna vez? El enlace (shareToken) se asigna al publicar y nada lo
// borra: sigue ahí aunque después se cierre o vuelva a revisión. Solo el dueño elimina uno así.
// (No se exporta: en un archivo "use server" solo se exportan acciones async.)
function yaSePublico(d: { status: string; shareToken: string | null }): boolean {
  return d.status === "publicado" || Boolean(d.shareToken);
}

// Elimina un expediente y todo lo suyo (grupo, hallazgos, notas, aperturas). Si nadie más usa su
// negocio, también se borra. Así se puede volver a buscar y diagnosticar el mismo negocio.
export async function eliminarExpediente(formData: FormData): Promise<void> {
  const sesion = await exigirSesion();
  const id = String(formData.get("diagnosticoId") ?? "");
  if (!z.uuid().safeParse(id).success) return;
  const d = await expedienteDe(sesion.organizacionId, id);
  // La regla mira si el informe ya se publicó, no el estado de ahora: cerrarlo antes no la brinca.
  if (yaSePublico(d) && sesion.rol !== "dueno") throw new Error("Solo el dueño elimina un informe que ya se publicó.");
  await db.delete(schema.diagnoses).where(eq(schema.diagnoses.id, d.id));
  const [otro] = await db.select({ id: schema.diagnoses.id }).from(schema.diagnoses).where(eq(schema.diagnoses.businessId, d.businessId)).limit(1);
  if (!otro) await db.delete(schema.businesses).where(eq(schema.businesses.id, d.businessId));
  revalidatePath("/tablero");
  revalidatePath("/expedientes");
  const { redirect } = await import("next/navigation");
  redirect("/expedientes");
}
