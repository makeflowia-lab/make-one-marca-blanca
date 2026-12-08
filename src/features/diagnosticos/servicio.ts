import "server-only";
import { and, count, countDistinct, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { diagnoses, businesses, reportViews, conversations } = schema;

// Última apertura del informe por el dueño del negocio y último "siguiente paso" anotado.
const ultimaApertura = sql<Date | null>`(select max(${reportViews.viewedAt}) from ${reportViews} where ${reportViews.diagnosisId} = ${diagnoses.id})`;
const ultimoPaso = sql<string | null>`(select ${conversations.nextStep} from ${conversations} where ${conversations.diagnosisId} = ${diagnoses.id} and ${conversations.nextStep} is not null order by ${conversations.createdAt} desc limit 1)`;

export async function listarExpedientes(organizacionId: string, limite = 50) {
  return db
    .select({
      id: diagnoses.id,
      folio: diagnoses.folio,
      estado: diagnoses.status,
      busqueda: diagnoses.customerQuery,
      creado: diagnoses.createdAt,
      negocio: businesses.name,
      ciudad: businesses.city,
      sitioWeb: businesses.website,
      abierto: ultimaApertura.mapWith((v) => (v ? new Date(v) : null)),
      siguientePaso: ultimoPaso,
    })
    .from(diagnoses)
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .where(eq(diagnoses.organizationId, organizacionId))
    .orderBy(desc(diagnoses.createdAt))
    .limit(limite);
}

export type FilaExpediente = Awaited<ReturnType<typeof listarExpedientes>>[number];

export async function contarPorEstado(organizacionId: string, desde: Date) {
  const filas = await db
    .select({ estado: diagnoses.status, total: count() })
    .from(diagnoses)
    .where(and(eq(diagnoses.organizationId, organizacionId), gte(diagnoses.createdAt, desde)))
    .groupBy(diagnoses.status);
  return Object.fromEntries(filas.map((f) => [f.estado, f.total])) as Partial<Record<(typeof filas)[number]["estado"], number>>;
}

// Informes que el dueño del negocio abrió al menos una vez en el periodo.
export async function contarAbiertos(organizacionId: string, desde: Date) {
  const [fila] = await db
    .select({ total: countDistinct(reportViews.diagnosisId) })
    .from(reportViews)
    .innerJoin(diagnoses, eq(diagnoses.id, reportViews.diagnosisId))
    .where(and(eq(diagnoses.organizationId, organizacionId), gte(reportViews.viewedAt, desde)));
  return fila?.total ?? 0;
}

export async function obtenerExpediente(organizacionId: string, id: string) {
  const [fila] = await db
    .select({ diagnostico: diagnoses, negocio: businesses })
    .from(diagnoses)
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .where(and(eq(diagnoses.organizationId, organizacionId), eq(diagnoses.id, id)))
    .limit(1);
  return fila ?? null;
}
