import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { leerCredencial } from "@/features/proveedores/servicio";
import { metricasMovil } from "@/features/analisis/complementos";
import { nombresDe } from "@/features/giros/familias";
import { rastrear } from "./rastreo";
import { PUNTOS_COMPARABLES, resumenPaginas, revisarSeo, type EstadoRevision, type Revision } from "./reglas";

export type ResultadoSeo = {
  urlFinal: string;
  https: boolean;
  sitemap: { url: string | null; urls: number };
  robotsTxt: { existe: boolean; bloqueos: string[] };
  paginas: ReturnType<typeof resumenPaginas>;
  rotos: { url: string; estado: number | string }[];
  enlacesRevisados: number;
  leidoEn: string;
  medidas: { lcpMs: number | null; cls: number | null };
  revisiones: Revision[];
  grupo: { letra: string; nombre: string; url: string; abre: boolean; estados: Record<string, EstadoRevision> }[];
  ciudad: string | null;
};

// Corre un análisis SEO guardado en seo_audits (se llama en segundo plano desde /api/seo).
export async function analizarSeo(organizacionId: string, auditoriaId: string) {
  const [a] = await db
    .select()
    .from(schema.seoAudits)
    .where(and(eq(schema.seoAudits.id, auditoriaId), eq(schema.seoAudits.organizationId, organizacionId)))
    .limit(1);
  if (!a) return;
  try {
    let ciudad: string | null = null;
    let claves: string[] = [];
    let competidores: { letra: string; nombre: string; url: string }[] = [];
    if (a.diagnosisId) {
      const [fila] = await db
        .select({ n: schema.businesses })
        .from(schema.diagnoses)
        .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
        .where(eq(schema.diagnoses.id, a.diagnosisId))
        .limit(1);
      ciudad = fila?.n.city ?? null;
      claves = nombresDe(fila?.n.vertical, fila?.n.giroLabel).claves;
      const grupo = await db
        .select()
        .from(schema.diagnosisCompetitors)
        .where(and(eq(schema.diagnosisCompetitors.diagnosisId, a.diagnosisId), eq(schema.diagnosisCompetitors.excluded, false)));
      competidores = grupo
        .filter((c) => c.website)
        .slice(0, 4)
        .map((c, i) => ({ letra: String.fromCharCode(65 + i), nombre: c.name, url: c.website! }));
    }

    const psi = await leerCredencial(organizacionId, "google_pagespeed");
    const [r, medidas, rastreosGrupo] = await Promise.all([
      rastrear(a.url),
      psi ? metricasMovil(psi.apiKey, a.url, organizacionId).catch(() => ({ lcpMs: null, cls: null })) : Promise.resolve({ lcpMs: null, cls: null }),
      Promise.all(competidores.map((c) => rastrear(c.url, true))),
    ]);
    if (!r.ok) throw new Error(r.error ?? "No se pudo leer la página.");

    const revisiones = revisarSeo(r, { palabraClave: a.keyword, ciudad, claves, ...medidas });
    const grupo = competidores.map((c, i) => {
      const rc = rastreosGrupo[i];
      const estados = Object.fromEntries(
        revisarSeo(rc, { palabraClave: a.keyword, ciudad })
          .filter((x) => PUNTOS_COMPARABLES.some((p) => p.codigo === x.codigo))
          .map((x) => [x.codigo, x.estado]),
      ) as Record<string, EstadoRevision>;
      return { ...c, abre: rc.ok, estados };
    });
    const resultado: ResultadoSeo = {
      urlFinal: r.urlFinal,
      https: r.https,
      sitemap: r.sitemap,
      robotsTxt: { existe: r.robotsTxt.existe, bloqueos: r.robotsTxt.bloqueos },
      paginas: resumenPaginas(r.paginas),
      rotos: r.rotos,
      enlacesRevisados: r.enlacesRevisados,
      leidoEn: r.leidoEn,
      medidas,
      revisiones,
      grupo,
      ciudad,
    };
    await db
      .update(schema.seoAudits)
      .set({ status: "listo", result: resultado as unknown as Record<string, unknown>, finishedAt: new Date(), error: null })
      .where(eq(schema.seoAudits.id, a.id));
  } catch (e) {
    await db
      .update(schema.seoAudits)
      .set({ status: "error", error: e instanceof Error ? e.message.slice(0, 300) : "Error", finishedAt: new Date() })
      .where(eq(schema.seoAudits.id, a.id));
  }
}
