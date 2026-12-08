import {
  type AnyPgColumn,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Todo Make One vive en el esquema "make_one" de la base neondb.
//
// Make One no usa Google Maps (decisión del dueño, 30-sep-2026). Nombres, coordenadas y datos de
// contacto salen de datos abiertos (DENUE, Overture), de los sitios web o del operador, y se
// guardan citando su fuente y edición.
export const makeOne = pgSchema("make_one");

// Capturas del sitio guardadas en la propia base (formato hex de Postgres: "\x…").
const bytea = customType<{ data: Buffer; driverData: string }>({
  dataType: () => "bytea",
  toDriver: (v) => `\\x${v.toString("hex")}`,
  fromDriver: (v) => Buffer.from(String(v).replace(/^\\x/, ""), "hex"),
});

// Bitácora del análisis: los pasos reales con su hora, como el panel "Análisis en curso" del prototipo.
export type PasoAnalisis = { paso: string; estado: "hecho" | "en_curso" | "omitido" | "error"; hora: string; detalle?: string };
export type Analisis = {
  log?: PasoAnalisis[];
  iniciado?: string;
  terminado?: string;
  conteoRadio?: number;
  // De dónde sale el conteo: "INEGI" (DENUE, México) u "Overture" (resto del mundo).
  fuenteConteo?: "INEGI" | "Overture";
  ediciones?: string[];
  gruposSinSitio?: number;
};
// accesoAbiertoHasta: fecha (ISO) hasta la que cualquiera entra como operador; sin ella, solo con invitación.
export type AjustesOrganizacion = { whatsappContacto?: string; firma?: string; accesoAbiertoHasta?: string };

export const memberRole = makeOne.enum("member_role", ["dueno", "operador"]);
export const diagnosisStatus = makeOne.enum("diagnosis_status", ["borrador", "en_revision", "publicado", "cerrado"]);
export const findingStatus = makeOne.enum("finding_status", ["detectado", "aprobado", "descartado"]);
// De dónde sale un dato: el sitio web, datos abiertos, el operador o el dueño del negocio.
export const dataOrigin = makeOne.enum("data_origin", ["sitio", "abiertos", "operador", "dueno"]);

const creado = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const actualizado = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const organizations = makeOne.table("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // Presupuesto mensual de tiles de CARTO para Make One (ver features/mapa/presupuesto.ts).
  mapTileBudget: integer("map_tile_budget").notNull().default(700_000),
  settings: jsonb("settings").$type<AjustesOrganizacion>().notNull().default({}),
  createdAt: creado(),
});

export const memberships = makeOne.table(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    clerkUserId: text("clerk_user_id").notNull(),
    email: text("email"),
    name: text("name"),
    role: memberRole("role").notNull().default("operador"),
    // Entró con el acceso abierto, sin invitación: sale del equipo cuando el acceso se cierra.
    openAccess: boolean("open_access").notNull().default(false),
    createdAt: creado(),
  },
  (t) => [uniqueIndex("memberships_clerk_user_uq").on(t.clerkUserId)],
);

// Invitaciones del dueño: quien entra con ese correo (verificado en Clerk) queda en el equipo.
export const invitations = makeOne.table(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRole("role").notNull().default("operador"),
    invitedBy: uuid("invited_by").references(() => memberships.id, { onDelete: "set null" }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: creado(),
  },
  (t) => [uniqueIndex("invitations_org_email_uq").on(t.organizationId, t.email)],
);

// Llaves de proveedores pegadas en Configuración. Van cifradas (AES-256-GCM con LLAVE_CIFRADO);
// en claro solo se guarda una pista de los últimos caracteres para reconocerlas.
export const providerCredentials = makeOne.table(
  "provider_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    secretCiphertext: text("secret_ciphertext").notNull(),
    hints: jsonb("hints").$type<Record<string, string>>().notNull().default({}),
    lastTestAt: timestamp("last_test_at", { withTimezone: true }),
    lastTestOk: boolean("last_test_ok"),
    lastTestMessage: text("last_test_message"),
    updatedBy: uuid("updated_by").references(() => memberships.id, { onDelete: "set null" }),
    updatedAt: actualizado(),
  },
  (t) => [uniqueIndex("provider_credentials_org_provider_uq").on(t.organizationId, t.provider)],
);

export const businesses = makeOne.table(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    // Nombre del expediente tal como lo captura el operador.
    name: text("name").notNull(),
    // Familia de giro (src/features/giros/familias.ts) o la categoría de su fuente si no está mapeada.
    vertical: text("vertical").notNull().default("dental"),
    // Giro tal como lo describe su fuente (p. ej. "Servicios veterinarios para mascotas").
    giroLabel: text("giro_label"),
    city: text("city"),
    website: text("website"),
    // Sitio que registran los datos abiertos pero que no abrió al crear el expediente: no se muestra
    // como su página, pero el análisis lo vuelve a probar y, si sigue caído, es un hallazgo.
    websiteRegistrado: text("website_registrado"),
    // Registro equivalente en datos abiertos: "denue" u "overture".
    openDataSource: text("open_data_source"),
    openDataId: text("open_data_id"),
    // De datos abiertos o capturadas por el operador.
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    createdBy: uuid("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [index("businesses_org_idx").on(t.organizationId)],
);

export const diagnoses = makeOne.table(
  "diagnoses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Folio visible (DX-0001) para hablar de un expediente sin copiar un uuid.
    folio: integer("folio").notNull().generatedAlwaysAsIdentity(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
    status: diagnosisStatus("status").notNull().default("borrador"),
    // La búsqueda con la que el cliente del negocio lo buscaría, p. ej. "dentista en Tuxtla".
    customerQuery: text("customer_query").notNull(),
    radiusM: integer("radius_m").notNull().default(3000),
    // Expediente desde cuyo entorno se pidió analizar este negocio ("Analizar este negocio" en Mi ubicación).
    origenId: uuid("origin_diagnosis_id").references((): AnyPgColumn => diagnoses.id, { onDelete: "set null" }),
    methodVersion: text("method_version").notNull().default("v0"),
    // Fuentes y ediciones con las que se armó, p. ej. "DENUE 05/2026", para citarlas en el informe.
    dataSources: text("data_sources").array().notNull().default([]),
    analysis: jsonb("analysis").$type<Analisis>().notNull().default({}),
    // Enlace a la demo que tu empresa prepara para la propuesta (sección 09 del informe).
    demoUrl: text("demo_url"),
    shareToken: text("share_token"),
    approvedBy: uuid("approved_by").references(() => memberships.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [
    index("diagnoses_org_idx").on(t.organizationId),
    uniqueIndex("diagnoses_share_token_uq").on(t.shareToken),
  ],
);

// El grupo de comparación queda fijo al aprobar el diagnóstico.
export const diagnosisCompetitors = makeOne.table(
  "diagnosis_competitors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
    origin: dataOrigin("origin").notNull(),
    openDataSource: text("open_data_source"),
    openDataId: text("open_data_id"),
    name: text("name").notNull(),
    website: text("website"),
    facebook: text("facebook"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    distanceM: integer("distance_m"),
    // Lugar dentro del grupo al aprobar (por distancia al negocio).
    rankAtApproval: smallint("rank_at_approval"),
    excluded: boolean("excluded").notNull().default(false),
    exclusionReason: text("exclusion_reason"),
    createdAt: creado(),
  },
  (t) => [index("diagnosis_competitors_diagnosis_idx").on(t.diagnosisId)],
);

// Hechos de un sitio web con su evidencia (fragmento, URL, fecha). competitorId nulo = el negocio diagnosticado.
export const siteAudits = makeOne.table(
  "site_audits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
    competitorId: uuid("competitor_id").references(() => diagnosisCompetitors.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    status: text("status").notNull().default("pendiente"),
    facts: jsonb("facts").$type<Record<string, unknown>>().notNull().default({}),
    pagespeed: jsonb("pagespeed").$type<Record<string, unknown>>(),
    error: text("error"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }),
    createdAt: creado(),
  },
  (t) => [index("site_audits_diagnosis_idx").on(t.diagnosisId)],
);

// Capturas del sitio del negocio diagnosticado (Vercel Blob) con su huella sha256.
export const evidenceAssets = makeOne.table("evidence_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
  siteAuditId: uuid("site_audit_id").references(() => siteAudits.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  blobUrl: text("blob_url"),
  contentType: text("content_type"),
  data: bytea("data"),
  sha256: text("sha256").notNull(),
  width: integer("width"),
  height: integer("height"),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
});

// Catálogo de reglas: cada hallazgo sale de una regla con código, nunca de una puntuación global.
export const findingCatalog = makeOne.table("finding_catalog", {
  code: text("code").primaryKey(),
  vertical: text("vertical").notNull().default("dental"),
  title: text("title").notNull(),
  rule: text("rule").notNull(),
  origin: dataOrigin("origin").notNull(),
  template: text("template").notNull(),
  methodVersion: text("method_version").notNull().default("v0"),
  active: boolean("active").notNull().default(true),
});

export const findings = makeOne.table(
  "findings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
    code: text("code").notNull().references(() => findingCatalog.code),
    origin: dataOrigin("origin").notNull(),
    // "oportunidad" u "fortaleza": ambas salen de las mismas reglas.
    tipo: text("tipo").notNull().default("oportunidad"),
    status: findingStatus("status").notNull().default("detectado"),
    priority: smallint("priority"),
    // Texto aprobado por una persona antes de compartir.
    approvedText: text("approved_text"),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default({}),
    // Las siete partes de una oportunidad, redactadas desde la plantilla del catálogo.
    partes: jsonb("partes").$type<Record<string, string>>().notNull().default({}),
    createdAt: creado(),
  },
  (t) => [index("findings_diagnosis_idx").on(t.diagnosisId)],
);

// Recorridos de cámara de la vista de mapa, como movimientos relativos al negocio.
export const scenes = makeOne.table("scenes", {
  id: uuid("id").primaryKey().defaultRandom(),
  diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  steps: jsonb("steps").$type<unknown[]>().notNull().default([]),
  createdAt: creado(),
});

// Notas de la conversación con el dueño. Datos personales: requieren aviso de privacidad.
export const conversations = makeOne.table("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => memberships.id, { onDelete: "set null" }),
  notes: text("notes"),
  ownerAnswers: jsonb("owner_answers").$type<Record<string, string>>().notNull().default({}),
  nextStep: text("next_step"),
  createdAt: creado(),
});

export const reportViews = makeOne.table(
  "report_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    diagnosisId: uuid("diagnosis_id").notNull().references(() => diagnoses.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
    device: text("device"),
    openedMap: boolean("opened_map").notNull().default(false),
  },
  (t) => [index("report_views_diagnosis_idx").on(t.diagnosisId)],
);

// Copia local de datos abiertos de negocios (DENUE cada edición semestral, Overture cada mes).
// La competencia y los conteos salen de aquí, no de consultas en vivo. De teléfono y correo solo
// se guarda si existen: muchos son de personas (datos personales) y el análisis no los necesita.
export const openPlaces = makeOne.table(
  "open_places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    // Edición citada en el informe, p. ej. "DENUE 05/2026" u "Overture 2026-09-23.1".
    release: text("release").notNull(),
    name: text("name").notNull(),
    // Nombre en minúsculas y sin acentos, con índice de trigramas para buscar rápido.
    nameNorm: text("name_norm"),
    category: text("category").notNull(),
    // Giro legible de la fuente y familia de giro que une DENUE y Overture.
    activity: text("activity"),
    familia: text("familia"),
    country: text("country"),
    address: text("address"),
    municipality: text("municipality"),
    state: text("state"),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    website: text("website"),
    facebook: text("facebook"),
    hasPhone: boolean("has_phone").notNull().default(false),
    hasEmail: boolean("has_email").notNull().default(false),
    employeesBand: text("employees_band"),
    registeredAt: date("registered_at"),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("open_places_source_uq").on(t.source, t.sourceId),
    index("open_places_category_idx").on(t.category),
    index("open_places_familia_idx").on(t.familia),
    index("open_places_lat_lng_idx").on(t.lat, t.lng),
  ],
);

// Zonas del mundo cuyos negocios ya están en open_places (se cargan bajo demanda desde Overture;
// en México también del DENUE). Una búsqueda fuera de toda zona ofrece cargar la suya.
export const zones = makeOne.table("zones", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  source: text("source").notNull(),
  release: text("release").notNull(),
  minLat: doublePrecision("min_lat").notNull(),
  minLng: doublePrecision("min_lng").notNull(),
  maxLat: doublePrecision("max_lat").notNull(),
  maxLng: doublePrecision("max_lng").notNull(),
  places: integer("places").notNull().default(0),
  loadedAt: timestamp("loaded_at", { withTimezone: true }).notNull().defaultNow(),
});

// Análisis SEO (menú 05): revisiones de posicionamiento de una página, opcionalmente ligadas a un
// expediente para compararse con su grupo. Sin calificación global: cada revisión dice bien, mejorar o falta.
export const seoAudits = makeOne.table(
  "seo_audits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    diagnosisId: uuid("diagnosis_id").references(() => diagnoses.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    keyword: text("keyword"),
    status: text("status").notNull().default("en_curso"),
    result: jsonb("result").$type<Record<string, unknown>>().notNull().default({}),
    error: text("error"),
    createdBy: uuid("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: creado(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("seo_audits_org_idx").on(t.organizationId)],
);

// Llamadas por servicio y día, con costo estimado: alimenta "Costos y límites".
export const apiUsage = makeOne.table(
  "api_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    service: text("service").notNull(),
    sku: text("sku").notNull(),
    day: date("day").notNull(),
    calls: integer("calls").notNull().default(0),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 4 }).notNull().default("0"),
  },
  (t) => [uniqueIndex("api_usage_org_service_sku_day_uq").on(t.organizationId, t.service, t.sku, t.day)],
);
