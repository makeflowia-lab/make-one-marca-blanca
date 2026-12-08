import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { analizarSeo } from "@/features/seo/motor";
import { enSegundoPlano } from "@/features/trabajos/cola";

// Lanza un análisis SEO en segundo plano; la página del análisis se actualiza sola mientras corre.
export const maxDuration = 300;

const Pedido = z.object({
  url: z.string().trim().max(300).optional(),
  diagnosticoId: z.uuid().optional(),
  palabraClave: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  const sesion = await obtenerSesion();
  if (!sesion) return Response.json({ error: "Sin acceso" }, { status: 403 });
  const leido = Pedido.safeParse(await req.json().catch(() => null));
  if (!leido.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  let { url } = leido.data;
  const { diagnosticoId, palabraClave } = leido.data;

  if (diagnosticoId) {
    const [f] = await db
      .select({ web: schema.businesses.website, registrada: schema.businesses.websiteRegistrado })
      .from(schema.diagnoses)
      .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
      .where(and(eq(schema.diagnoses.id, diagnosticoId), eq(schema.diagnoses.organizationId, sesion.organizacionId)))
      .limit(1);
    if (!f) return Response.json({ error: "Expediente no encontrado" }, { status: 404 });
    url ||= f.web ?? f.registrada ?? undefined;
  }
  if (!url) return Response.json({ error: "Escribe la dirección de la página o elige un expediente con sitio." }, { status: 400 });
  const normal = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    if (!new URL(normal).hostname.includes(".")) throw new Error();
  } catch {
    return Response.json({ error: "La dirección no parece válida." }, { status: 400 });
  }

  const [a] = await db
    .insert(schema.seoAudits)
    .values({ organizationId: sesion.organizacionId, diagnosisId: diagnosticoId ?? null, url: normal, keyword: palabraClave || null, createdBy: sesion.miembroId })
    .returning({ id: schema.seoAudits.id });
  await enSegundoPlano({ tipo: "seo", organizacionId: sesion.organizacionId, auditoriaId: a.id }, () => analizarSeo(sesion.organizacionId, a.id));
  return Response.json({ id: a.id }, { status: 202 });
}
