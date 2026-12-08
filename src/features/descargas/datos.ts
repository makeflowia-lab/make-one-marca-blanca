import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ETIQUETA_ESTADO, folio } from "@/features/diagnosticos/formato";
import type { Hoja } from "./excel";

// Descargas por sección (1-nov-2026). Cada hoja se arma en el servidor con la organización de la sesión
// (la ruta /api/descargas la toma de obtenerSesion, nunca de un dato del navegador).
// Las llaves de proveedores NO salen: solo cuál está guardada y su última prueba.

const {
  diagnoses,
  businesses,
  conversations,
  findings,
  findingCatalog,
  diagnosisCompetitors,
  seoAudits,
  apiUsage,
  memberships,
  invitations,
  providerCredentials,
} = schema;

const TOPE = 20000;

const fechaLarga = new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const f = (d: Date | string | null | undefined) => (d ? fechaLarga.format(new Date(d)) : "");
const t = (v: unknown) => (v == null ? "" : String(v));
const objetoATexto = (o: Record<string, unknown> | null | undefined) =>
  o && Object.keys(o).length
    ? Object.entries(o)
        .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
        .join("\n")
    : "";

export const SECCIONES = {
  expedientes: "Expedientes",
  notas: "Conversación",
  hallazgos: "Hallazgos",
  competencia: "Competencia",
  seo: "Análisis SEO",
  costos: "Costos",
  equipo: "Equipo",
} as const;
export type Seccion = keyof typeof SECCIONES | "todo";

async function hojaExpedientes(org: string): Promise<Hoja> {
  const filas = await db
    .select({
      folio: diagnoses.folio,
      negocio: businesses.name,
      giro: businesses.giroLabel,
      ciudad: businesses.city,
      sitio: businesses.website,
      busqueda: diagnoses.customerQuery,
      radio: diagnoses.radiusM,
      estado: diagnoses.status,
      creado: diagnoses.createdAt,
      aprobado: diagnoses.approvedAt,
      actualizado: diagnoses.updatedAt,
    })
    .from(diagnoses)
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .where(eq(diagnoses.organizationId, org))
    .orderBy(desc(diagnoses.createdAt))
    .limit(TOPE);
  return {
    hoja: SECCIONES.expedientes,
    columnas: [
      { titulo: "Folio", ancho: 10 },
      { titulo: "Negocio", ancho: 34 },
      { titulo: "Giro", ancho: 20 },
      { titulo: "Ciudad", ancho: 18 },
      { titulo: "Sitio web", ancho: 30 },
      { titulo: "Búsqueda del cliente", ancho: 24 },
      { titulo: "Radio (m)", ancho: 10 },
      { titulo: "Estado", ancho: 13 },
      { titulo: "Creado", ancho: 18 },
      { titulo: "Aprobado", ancho: 18 },
      { titulo: "Última modificación", ancho: 18 },
    ],
    filas: filas.map((x) => [
      folio(x.folio),
      x.negocio,
      t(x.giro),
      t(x.ciudad),
      t(x.sitio),
      x.busqueda,
      x.radio,
      ETIQUETA_ESTADO[x.estado],
      f(x.creado),
      f(x.aprobado),
      f(x.actualizado),
    ]),
    nota: "Incluye los expedientes en borrador, en revisión, publicados y cerrados.",
  };
}

async function hojaNotas(org: string): Promise<Hoja> {
  const filas = await db
    .select({
      folio: diagnoses.folio,
      negocio: businesses.name,
      creado: conversations.createdAt,
      autor: memberships.name,
      correo: memberships.email,
      notas: conversations.notes,
      respuestas: conversations.ownerAnswers,
      paso: conversations.nextStep,
    })
    .from(conversations)
    .innerJoin(diagnoses, eq(diagnoses.id, conversations.diagnosisId))
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .leftJoin(memberships, eq(memberships.id, conversations.authorId))
    .where(eq(diagnoses.organizationId, org))
    .orderBy(desc(conversations.createdAt))
    .limit(TOPE);
  return {
    hoja: SECCIONES.notas,
    columnas: [
      { titulo: "Folio", ancho: 10 },
      { titulo: "Negocio", ancho: 30 },
      { titulo: "Fecha", ancho: 18 },
      { titulo: "Anotó", ancho: 24 },
      { titulo: "Notas", ancho: 50 },
      { titulo: "Respuestas del dueño", ancho: 50 },
      { titulo: "Siguiente paso", ancho: 32 },
    ],
    filas: filas.map((x) => [folio(x.folio), x.negocio, f(x.creado), t(x.autor ?? x.correo), t(x.notas), objetoATexto(x.respuestas), t(x.paso)]),
  };
}

async function hojaHallazgos(org: string): Promise<Hoja> {
  const filas = await db
    .select({
      folio: diagnoses.folio,
      negocio: businesses.name,
      codigo: findings.code,
      titulo: findingCatalog.title,
      tipo: findings.tipo,
      estado: findings.status,
      prioridad: findings.priority,
      origen: findings.origin,
      texto: findings.approvedText,
      creado: findings.createdAt,
    })
    .from(findings)
    .innerJoin(diagnoses, eq(diagnoses.id, findings.diagnosisId))
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .leftJoin(findingCatalog, eq(findingCatalog.code, findings.code))
    .where(eq(diagnoses.organizationId, org))
    .orderBy(desc(diagnoses.createdAt), asc(findings.priority))
    .limit(TOPE);
  return {
    hoja: SECCIONES.hallazgos,
    columnas: [
      { titulo: "Folio", ancho: 10 },
      { titulo: "Negocio", ancho: 30 },
      { titulo: "Código", ancho: 16 },
      { titulo: "Hallazgo", ancho: 36 },
      { titulo: "Tipo", ancho: 14 },
      { titulo: "Estado", ancho: 12 },
      { titulo: "Prioridad", ancho: 10 },
      { titulo: "Origen del dato", ancho: 14 },
      { titulo: "Texto aprobado", ancho: 60 },
      { titulo: "Detectado", ancho: 18 },
    ],
    filas: filas.map((x) => [folio(x.folio), x.negocio, x.codigo, t(x.titulo), x.tipo, x.estado, x.prioridad, x.origen, t(x.texto), f(x.creado)]),
    nota: "Todos los hallazgos: detectados, aprobados y descartados, también de expedientes sin publicar.",
  };
}

async function hojaCompetencia(org: string): Promise<Hoja> {
  const filas = await db
    .select({
      folio: diagnoses.folio,
      negocio: businesses.name,
      nombre: diagnosisCompetitors.name,
      sitio: diagnosisCompetitors.website,
      facebook: diagnosisCompetitors.facebook,
      distancia: diagnosisCompetitors.distanceM,
      lugar: diagnosisCompetitors.rankAtApproval,
      excluido: diagnosisCompetitors.excluded,
      motivo: diagnosisCompetitors.exclusionReason,
      origen: diagnosisCompetitors.origin,
    })
    .from(diagnosisCompetitors)
    .innerJoin(diagnoses, eq(diagnoses.id, diagnosisCompetitors.diagnosisId))
    .innerJoin(businesses, eq(businesses.id, diagnoses.businessId))
    .where(eq(diagnoses.organizationId, org))
    .orderBy(desc(diagnoses.createdAt), asc(diagnosisCompetitors.distanceM))
    .limit(TOPE);
  return {
    hoja: SECCIONES.competencia,
    columnas: [
      { titulo: "Folio", ancho: 10 },
      { titulo: "Negocio", ancho: 30 },
      { titulo: "Competidor", ancho: 32 },
      { titulo: "Sitio web", ancho: 30 },
      { titulo: "Facebook", ancho: 30 },
      { titulo: "Distancia (m)", ancho: 12 },
      { titulo: "Lugar al aprobar", ancho: 12 },
      { titulo: "Excluido", ancho: 10 },
      { titulo: "Motivo", ancho: 30 },
      { titulo: "Origen del dato", ancho: 14 },
    ],
    filas: filas.map((x) => [
      folio(x.folio),
      x.negocio,
      x.nombre,
      t(x.sitio),
      t(x.facebook),
      x.distancia,
      x.lugar,
      x.excluido ? "Sí" : "No",
      t(x.motivo),
      x.origen,
    ]),
  };
}

async function hojaSeo(org: string): Promise<Hoja> {
  const filas = await db
    .select({
      url: seoAudits.url,
      clave: seoAudits.keyword,
      estado: seoAudits.status,
      resultado: seoAudits.result,
      error: seoAudits.error,
      creado: seoAudits.createdAt,
      terminado: seoAudits.finishedAt,
    })
    .from(seoAudits)
    .where(eq(seoAudits.organizationId, org))
    .orderBy(desc(seoAudits.createdAt))
    .limit(TOPE);
  return {
    hoja: SECCIONES.seo,
    columnas: [
      { titulo: "Sitio", ancho: 36 },
      { titulo: "Palabra clave", ancho: 22 },
      { titulo: "Estado", ancho: 12 },
      { titulo: "HTTPS", ancho: 8 },
      { titulo: "Enlaces revisados", ancho: 12 },
      { titulo: "Enlaces rotos", ancho: 12 },
      { titulo: "LCP (ms)", ancho: 10 },
      { titulo: "Error", ancho: 30 },
      { titulo: "Pedido", ancho: 18 },
      { titulo: "Terminado", ancho: 18 },
    ],
    filas: filas.map((x) => {
      const r = (x.resultado ?? {}) as { https?: boolean; enlacesRevisados?: number; rotos?: unknown[]; medidas?: { lcpMs?: number | null } };
      return [
        x.url,
        t(x.clave),
        x.estado,
        r.https == null ? "" : r.https ? "Sí" : "No",
        r.enlacesRevisados ?? null,
        Array.isArray(r.rotos) ? r.rotos.length : null,
        r.medidas?.lcpMs ?? null,
        t(x.error),
        f(x.creado),
        f(x.terminado),
      ];
    }),
    nota: "El plan de cada revisión, punto por punto, se descarga en Excel desde la revisión.",
  };
}

async function hojaCostos(org: string): Promise<Hoja> {
  const filas = await db
    .select({ dia: apiUsage.day, servicio: apiUsage.service, sku: apiUsage.sku, llamadas: apiUsage.calls, costo: apiUsage.estimatedCostUsd })
    .from(apiUsage)
    .where(eq(apiUsage.organizationId, org))
    .orderBy(desc(apiUsage.day), asc(apiUsage.service))
    .limit(TOPE);
  return {
    hoja: SECCIONES.costos,
    columnas: [
      { titulo: "Día", ancho: 12 },
      { titulo: "Servicio", ancho: 18 },
      { titulo: "Concepto", ancho: 28 },
      { titulo: "Llamadas", ancho: 10 },
      { titulo: "Costo estimado (USD)", ancho: 16 },
    ],
    filas: filas.map((x) => [t(x.dia), x.servicio, x.sku, x.llamadas, Number(x.costo)]),
    nota: "Costo estimado con la tarifa pública de cada proveedor; el cobro real lo hace el proveedor.",
  };
}

async function hojasEquipo(org: string): Promise<Hoja[]> {
  const [miembros, invitados, llaves] = await Promise.all([
    db
      .select({ nombre: memberships.name, correo: memberships.email, rol: memberships.role, abierto: memberships.openAccess, creado: memberships.createdAt })
      .from(memberships)
      .where(eq(memberships.organizationId, org))
      .orderBy(asc(memberships.createdAt)),
    db
      .select({ correo: invitations.email, rol: invitations.role, creado: invitations.createdAt, aceptada: invitations.acceptedAt })
      .from(invitations)
      .where(eq(invitations.organizationId, org))
      .orderBy(desc(invitations.createdAt)),
    db
      .select({ proveedor: providerCredentials.provider, prueba: providerCredentials.lastTestAt, ok: providerCredentials.lastTestOk, mensaje: providerCredentials.lastTestMessage, actualizada: providerCredentials.updatedAt })
      .from(providerCredentials)
      .where(eq(providerCredentials.organizationId, org)),
  ]);
  const rol = (r: string) => (r === "dueno" ? "Dueño" : "Operador");
  return [
    {
      hoja: SECCIONES.equipo,
      columnas: [
        { titulo: "Nombre", ancho: 28 },
        { titulo: "Correo", ancho: 32 },
        { titulo: "Rol", ancho: 12 },
        { titulo: "Entró por acceso abierto", ancho: 14 },
        { titulo: "Desde", ancho: 18 },
      ],
      filas: miembros.map((x) => [t(x.nombre), t(x.correo), rol(x.rol), x.abierto ? "Sí" : "No", f(x.creado)]),
    },
    {
      hoja: "Invitaciones",
      columnas: [
        { titulo: "Correo", ancho: 32 },
        { titulo: "Rol", ancho: 12 },
        { titulo: "Enviada", ancho: 18 },
        { titulo: "Aceptada", ancho: 18 },
      ],
      filas: invitados.map((x) => [x.correo, rol(x.rol), f(x.creado), x.aceptada ? f(x.aceptada) : "Pendiente"]),
    },
    {
      hoja: "Llaves de proveedores",
      columnas: [
        { titulo: "Proveedor", ancho: 20 },
        { titulo: "Guardada", ancho: 10 },
        { titulo: "Última prueba", ancho: 18 },
        { titulo: "Resultado", ancho: 12 },
        { titulo: "Mensaje", ancho: 40 },
        { titulo: "Actualizada", ancho: 18 },
      ],
      filas: llaves.map((x) => [x.proveedor, "Sí", f(x.prueba), x.ok == null ? "" : x.ok ? "Correcta" : "Falló", t(x.mensaje), f(x.actualizada)]),
      nota: "Por seguridad las llaves no se descargan: solo se dice cuáles están guardadas.",
    },
  ];
}

/** Hojas de una sección (o de todas) de la organización de la sesión. */
export async function hojasDe(org: string, seccion: Seccion): Promise<Hoja[]> {
  const quiere = (s: keyof typeof SECCIONES) => seccion === "todo" || seccion === s;
  const hojas: Hoja[] = [];
  if (quiere("expedientes")) hojas.push(await hojaExpedientes(org));
  if (quiere("notas")) hojas.push(await hojaNotas(org));
  if (quiere("hallazgos")) hojas.push(await hojaHallazgos(org));
  if (quiere("competencia")) hojas.push(await hojaCompetencia(org));
  if (quiere("seo")) hojas.push(await hojaSeo(org));
  if (quiere("costos")) hojas.push(await hojaCostos(org));
  if (quiere("equipo")) hojas.push(...(await hojasEquipo(org)));
  return hojas;
}
