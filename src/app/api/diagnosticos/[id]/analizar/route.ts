import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { analisisEnCurso, iniciarAnalisis } from "@/features/analisis/iniciar";

// El análisis corre en segundo plano (after): la pantalla consulta la bitácora mientras avanza.
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion();
  if (!sesion) return Response.json({ error: "Sin acceso" }, { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Expediente inválido" }, { status: 400 });

  const [d] = await db
    .select({ status: schema.diagnoses.status, analysis: schema.diagnoses.analysis })
    .from(schema.diagnoses)
    .where(and(eq(schema.diagnoses.id, id), eq(schema.diagnoses.organizationId, sesion.organizacionId), inArray(schema.diagnoses.status, ["borrador", "en_revision"])))
    .limit(1);
  if (!d) return Response.json({ error: "Solo se analiza un expediente en borrador o en revisión." }, { status: 409 });
  if (analisisEnCurso(d.analysis)) return Response.json({ error: "Ya hay un análisis en curso." }, { status: 409 });

  await iniciarAnalisis(sesion.organizacionId, id);
  return Response.json({ ok: true }, { status: 202 });
}
