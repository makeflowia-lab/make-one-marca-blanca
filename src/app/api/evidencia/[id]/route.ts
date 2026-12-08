import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { capturaDe } from "@/features/diagnosticos/expediente";

// Captura móvil del negocio para el panel (solo miembros de la organización dueña del expediente).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion();
  if (!sesion) return new Response("Sin acceso", { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("No encontrado", { status: 404 });
  const [d] = await db
    .select({ id: schema.diagnoses.id })
    .from(schema.diagnoses)
    .where(and(eq(schema.diagnoses.id, id), eq(schema.diagnoses.organizationId, sesion.organizacionId)))
    .limit(1);
  const c = d ? await capturaDe(d.id) : null;
  if (!c?.data) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(c.data), { headers: { "Content-Type": c.contentType ?? "image/jpeg", "Cache-Control": "private, max-age=300" } });
}
