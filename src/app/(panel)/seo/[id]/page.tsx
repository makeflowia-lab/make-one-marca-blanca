import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { exigirSesion } from "@/features/cuenta/sesion";
import { VistaResultado } from "@/features/seo/components/VistaResultado";

export const metadata = { title: "Análisis SEO" };

export default async function AnalisisSeo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sesion = await exigirSesion();
  const [a] = await db
    .select({ a: schema.seoAudits, d: schema.diagnoses, n: schema.businesses })
    .from(schema.seoAudits)
    .leftJoin(schema.diagnoses, eq(schema.diagnoses.id, schema.seoAudits.diagnosisId))
    .leftJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .where(and(eq(schema.seoAudits.id, id), eq(schema.seoAudits.organizationId, sesion.organizacionId)))
    .limit(1);
  if (!a) notFound();
  return <VistaResultado s={a.a} d={a.d} n={a.n} />;
}
