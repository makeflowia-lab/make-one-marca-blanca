import "server-only";
import { and, asc, count, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import type { HechosSitio } from "@/features/analisis/sitio";
import { clasificarMedicion, comparar, plazo, type Comparacion, type Hallazgo, type Medicion, type Render, type SitioComparado } from "@/features/analisis/reglas";
import { nombresDe } from "@/features/giros/familias";

export type Competidor = typeof schema.diagnosisCompetitors.$inferSelect & { letra: string | null };
export type HallazgoGuardado = typeof schema.findings.$inferSelect & { partes: Hallazgo["partes"] };

// Todo lo que muestran las pestañas del expediente, el modo presentación y el informe.
export async function cargarExpediente(filtro: { organizacionId: string; id: string } | { token: string }) {
  const donde =
    "token" in filtro
      ? eq(schema.diagnoses.shareToken, filtro.token)
      : and(eq(schema.diagnoses.id, filtro.id), eq(schema.diagnoses.organizationId, filtro.organizacionId));
  const [fila] = await db
    .select({ d: schema.diagnoses, n: schema.businesses, org: schema.organizations })
    .from(schema.diagnoses)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.diagnoses.organizationId))
    .where(donde)
    .limit(1);
  if (!fila) return null;
  const id = fila.d.id;

  const [competidoresBase, auditorias, hallazgos, conversaciones, [captura], [vistas]] = await Promise.all([
    db.select().from(schema.diagnosisCompetitors).where(eq(schema.diagnosisCompetitors.diagnosisId, id)).orderBy(asc(schema.diagnosisCompetitors.rankAtApproval), asc(schema.diagnosisCompetitors.createdAt)),
    db.select().from(schema.siteAudits).where(eq(schema.siteAudits.diagnosisId, id)),
    db.select().from(schema.findings).where(eq(schema.findings.diagnosisId, id)).orderBy(asc(schema.findings.priority), asc(schema.findings.createdAt)),
    db.select().from(schema.conversations).where(eq(schema.conversations.diagnosisId, id)).orderBy(desc(schema.conversations.createdAt)),
    db
      .select({ id: schema.evidenceAssets.id, capturedAt: schema.evidenceAssets.capturedAt })
      .from(schema.evidenceAssets)
      .where(and(eq(schema.evidenceAssets.diagnosisId, id), eq(schema.evidenceAssets.kind, "captura_movil")))
      .limit(1),
    db.select({ total: count() }).from(schema.reportViews).where(eq(schema.reportViews.diagnosisId, id)),
  ]);

  // Letras A, B, C… solo para los que siguen en el grupo (en orden de distancia).
  let i = 0;
  const competidores: Competidor[] = competidoresBase.map((c) => ({ ...c, letra: c.excluded ? null : String.fromCharCode(65 + i++) }));

  const aSitio = (a: (typeof auditorias)[number] | undefined): Pick<SitioComparado, "sitio" | "render" | "lcpMs" | "medicion"> => {
    if (!a) return { sitio: null };
    const f = a.facts as unknown as HechosSitio & { render?: Render; medicionTipo?: Medicion | null };
    return {
      sitio: f,
      render: f.render ?? undefined,
      lcpMs: (a.pagespeed as { lcpMs?: number } | null)?.lcpMs ?? null,
      medicion: f.medicionTipo ?? undefined,
    };
  };
  const negocio: SitioComparado = { clave: "negocio", nombre: fila.n.name, ...aSitio(auditorias.find((a) => a.competitorId === null)) };
  const grupo: SitioComparado[] = competidores
    .filter((c) => !c.excluded && c.letra)
    .map((c) => ({ clave: c.letra!, nombre: c.name, ...aSitio(auditorias.find((a) => a.competitorId === c.id)) }));
  if (!negocio.medicion) clasificarMedicion([negocio, ...grupo]);
  const giro = nombresDe(fila.n.vertical, fila.n.giroLabel);
  const comparacion: Comparacion | null = auditorias.length ? comparar(negocio, grupo, giro) : null;

  const lista = hallazgos as HallazgoGuardado[];
  return {
    d: fila.d,
    n: fila.n,
    ajustes: fila.org.settings,
    giro,
    competidores,
    negocio,
    grupo,
    comparacion,
    oportunidades: lista.filter((h) => h.tipo === "oportunidad"),
    fortalezas: lista.filter((h) => h.tipo === "fortaleza"),
    conversaciones,
    capturaId: captura?.id ?? null,
    capturaFecha: captura?.capturedAt ?? null,
    vistas: vistas?.total ?? 0,
  };
}

export type Expediente = NonNullable<Awaited<ReturnType<typeof cargarExpediente>>>;

// Texto final de un hallazgo: el editado por el operador, si lo hay.
export const textoDe = (h: HallazgoGuardado) => h.approvedText || h.partes.hallazgo;

export const ETIQUETA_PRIORIDAD: Record<number, string> = { 1: "alta", 2: "media", 3: "baja" };

// Plan de acción agrupado por plazo, con folios OP-01… en el orden de las oportunidades aprobadas.
export function planDe(aprobadas: HallazgoGuardado[]) {
  const grupos: Record<"Esta semana" | "Este mes" | "Proyecto", { op: string; accion: string; quien: string; esfuerzo: string }[]> = {
    "Esta semana": [],
    "Este mes": [],
    Proyecto: [],
  };
  aprobadas.forEach((h, i) => {
    grupos[plazo(h.partes)].push({ op: `OP-${String(i + 1).padStart(2, "0")}`, accion: h.partes.accion, quien: h.partes.quien, esfuerzo: h.partes.esfuerzo });
  });
  return grupos;
}

export async function registrarVista(diagnosticoId: string, dispositivo: string) {
  await db.insert(schema.reportViews).values({ diagnosisId: diagnosticoId, device: dispositivo });
}

export async function capturaDe(diagnosticoId: string) {
  const [c] = await db
    .select({ data: schema.evidenceAssets.data, contentType: schema.evidenceAssets.contentType })
    .from(schema.evidenceAssets)
    .where(and(eq(schema.evidenceAssets.diagnosisId, diagnosticoId), eq(schema.evidenceAssets.kind, "captura_movil"), isNull(schema.evidenceAssets.blobUrl)))
    .limit(1);
  return c ?? null;
}
