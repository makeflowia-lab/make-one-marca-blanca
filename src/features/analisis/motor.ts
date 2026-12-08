import "server-only";
import { and, eq, inArray, not, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { PasoAnalisis } from "@/db/schema";
import { leerCredencial } from "@/features/proveedores/servicio";
import { armarGrupo, TAMANO_GRUPO, type Lugar } from "./grupo";
import { leerSitio, sitioVacio, type HechosSitio } from "./sitio";
import { capturaMovil, cargaMovil, contactoEnPrimeraPantalla, extraerConModelo } from "./complementos";
import { clasificarMedicion, evaluar, type SitioComparado } from "./reglas";
import { CATALOGO, METODO } from "./catalogo";
import { nombresDe } from "@/features/giros/familias";

const hora = () => new Date().toISOString();
const fechaCorta = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" });

// Bitácora en la base: cada paso con su hora (lo que muestra el panel "Análisis en curso").
class Bitacora {
  pasos: PasoAnalisis[] = [];
  private diagnosticoId: string;
  constructor(diagnosticoId: string) {
    this.diagnosticoId = diagnosticoId;
  }
  async guardar(extra: Record<string, unknown> = {}) {
    await db
      .update(schema.diagnoses)
      .set({ analysis: sql`${schema.diagnoses.analysis} || ${JSON.stringify({ log: this.pasos, ...extra })}::jsonb`, updatedAt: new Date() })
      .where(eq(schema.diagnoses.id, this.diagnosticoId));
  }
  async paso<T>(nombre: string, fn: () => Promise<{ valor: T; detalle?: string; omitido?: boolean }>): Promise<T | null> {
    const i = this.pasos.push({ paso: nombre, estado: "en_curso", hora: hora() }) - 1;
    await this.guardar();
    try {
      const r = await fn();
      this.pasos[i] = { paso: nombre, estado: r.omitido ? "omitido" : "hecho", hora: hora(), detalle: r.detalle };
      await this.guardar();
      return r.omitido ? null : r.valor;
    } catch (e) {
      this.pasos[i] = { paso: nombre, estado: "error", hora: hora(), detalle: e instanceof Error ? e.message.slice(0, 200) : "Error" };
      await this.guardar();
      return null;
    }
  }
}

export async function analizar(organizacionId: string, diagnosticoId: string) {
  const [fila] = await db
    .select({ d: schema.diagnoses, n: schema.businesses })
    .from(schema.diagnoses)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.diagnoses.businessId))
    .where(and(eq(schema.diagnoses.id, diagnosticoId), eq(schema.diagnoses.organizationId, organizacionId)))
    .limit(1);
  if (!fila) throw new Error("Expediente no encontrado.");
  const { d, n } = fila;
  const giro = nombresDe(n.vertical, n.giroLabel);
  const b = new Bitacora(diagnosticoId);
  await db
    .update(schema.diagnoses)
    .set({ analysis: { log: [], iniciado: hora() }, methodVersion: METODO })
    .where(eq(schema.diagnoses.id, diagnosticoId));

  const [cloudflare, pagespeed, modelo] = await Promise.all([
    leerCredencial(organizacionId, "cloudflare_browser_run"),
    leerCredencial(organizacionId, "google_pagespeed"),
    leerCredencial(organizacionId, "modelo_lenguaje"),
  ]);

  // 1) Ubicación: el negocio necesita coordenadas de datos abiertos para armar el grupo.
  const ubicado = await b.paso("Ubicación en DENUE y Overture", async () => {
    if (n.lat === null || n.lng === null) throw new Error("El negocio se capturó a mano y no tiene ubicación en los datos abiertos.");
    return { valor: { lat: n.lat, lng: n.lng }, detalle: n.openDataSource === "denue" ? "INEGI · DENUE" : "Overture Maps" };
  });

  // 2) Grupo de comparación dentro del radio (respeta exclusiones hechas por el operador).
  const previos = await db.select().from(schema.diagnosisCompetitors).where(eq(schema.diagnosisCompetitors.diagnosisId, diagnosticoId));
  const excluidos = new Set(previos.filter((c) => c.excluded).map((c) => `${c.openDataSource}:${c.openDataId}`));
  const grupo = ubicado
    ? await b.paso(`Grupo de comparación a ${d.radiusM / 1000} km`, async () => {
        const r = await armarGrupo(
          { ...ubicado, name: n.name, website: n.website, openDataSource: n.openDataSource, openDataId: n.openDataId, familia: n.vertical },
          d.radiusM,
          excluidos,
        );
        const conteo = r.conteoDenue ? `${r.conteoDenue} en el DENUE` : `${r.conteoUnicos} en Overture`;
        return { valor: r, detalle: `${r.grupo.length} candidatos con sitio · ${conteo} a ${d.radiusM / 1000} km` };
      })
    : null;

  // Portadas de los candidatos: el grupo son los primeros cuyos sitios sí abren.
  const agregados = previos.filter((c) => c.origin === "dueno" && !c.excluded);
  const leidos = await b.paso("Sitios del grupo", async () => {
    const candidatos = grupo?.grupo ?? [];
    const lecturas = await Promise.all(candidatos.map((c) => leerSitio(c.website!, false, giro.claves)));
    const cupo = Math.max(0, TAMANO_GRUPO - agregados.length);
    const elegidos: { lugar: Lugar; sitio: HechosSitio }[] = [];
    let sinAbrir = 0;
    candidatos.forEach((c, i) => {
      if (elegidos.length >= cupo) return;
      if (lecturas[i].ok) elegidos.push({ lugar: c, sitio: lecturas[i] });
      else sinAbrir++;
    });
    const deAgregados = await Promise.all(agregados.map((c) => (c.website ? leerSitio(c.website, false, giro.claves) : Promise.resolve(null))));
    return {
      valor: { elegidos, deAgregados },
      detalle: `${elegidos.length + deAgregados.filter((x) => x?.ok).length} sitios leídos${sinAbrir > 0 ? ` · ${sinAbrir} más cercanos no abrieron y se saltaron` : ""}`,
    };
  });

  // Guarda el grupo: se reemplazan los automáticos; se conservan exclusiones y los que nombró el dueño.
  await db
    .delete(schema.diagnosisCompetitors)
    .where(and(eq(schema.diagnosisCompetitors.diagnosisId, diagnosticoId), eq(schema.diagnosisCompetitors.excluded, false), not(eq(schema.diagnosisCompetitors.origin, "dueno"))));
  const elegidos = leidos?.elegidos ?? [];
  const insertados = elegidos.length
    ? await db
        .insert(schema.diagnosisCompetitors)
        .values(
          elegidos.map(({ lugar: g }, i) => ({
            diagnosisId: diagnosticoId,
            origin: "abiertos" as const,
            openDataSource: g.source,
            openDataId: g.sourceId,
            name: g.name,
            website: g.website,
            facebook: g.facebook,
            lat: g.lat,
            lng: g.lng,
            distanceM: g.distanciaM,
            rankAtApproval: i + 1,
          })),
        )
        .returning()
    : [];
  const competidores = [...insertados, ...agregados].slice(0, 5);

  // 3) Sitio del negocio (portada y hasta dos páginas internas).
  // Se conserva la lectura aunque falle: el motivo (p. ej. "el dominio ya no existe") es un hallazgo.
  // Si no tiene página pero la fuente registra una que no abría, se vuelve a probar: sigue siendo su sitio conocido.
  const urlSitio = n.website ?? n.websiteRegistrado;
  let lectura: HechosSitio | null = null;
  if (urlSitio) {
    await b.paso("Sitio del negocio", async () => {
      lectura = await leerSitio(urlSitio, true, giro.claves);
      if (!lectura.ok) throw new Error(lectura.error);
      return { valor: lectura, detalle: `${lectura.paginas.length} páginas` };
    });
  }
  const sitioNegocio: HechosSitio | null = urlSitio ? (lectura ?? sitioVacio(urlSitio, "No se pudo leer.")) : null;
  if (!urlSitio) b.pasos.push({ paso: "Sitio del negocio", estado: "omitido", hora: hora(), detalle: "No tiene sitio propio registrado" });

  const sitiosGrupo = [...elegidos.map((x) => x.sitio), ...(leidos?.deAgregados ?? [])];

  const comparados: SitioComparado[] = [
    { clave: "negocio", nombre: n.name, sitio: sitioNegocio },
    ...competidores.map((c, i) => ({ clave: String.fromCharCode(65 + i), nombre: c.name, sitio: sitiosGrupo?.[i] ?? null })),
  ];

  // 5) Render móvil (Cloudflare Browser Run): contacto en la primera pantalla y captura.
  if (cloudflare && sitioNegocio?.ok) {
    await b.paso("Render móvil y posición de botones", async () => {
      const cf = { accountId: cloudflare.accountId, apiToken: cloudflare.apiToken };
      const objetivos = comparados.filter((c) => c.sitio?.ok);
      const r = await Promise.all(objetivos.map((c) => contactoEnPrimeraPantalla(cf, c.sitio!.urlFinal ?? c.sitio!.url, organizacionId).catch(() => null)));
      objetivos.forEach((c, i) => (c.render = r[i] ? { visible: r[i]!.visible, primeroPx: r[i]!.primeroPx } : null));
      // La captura solo vale si el navegador sí pudo abrir el sitio del negocio (si no, sería una página de error).
      const abrio = Boolean(r[objetivos.findIndex((c) => c.clave === "negocio")]);
      const captura = abrio ? await capturaMovil(cf, sitioNegocio.urlFinal ?? sitioNegocio.url, organizacionId).catch(() => null) : null;
      await db.delete(schema.evidenceAssets).where(eq(schema.evidenceAssets.diagnosisId, diagnosticoId));
      if (captura) {
        await db.insert(schema.evidenceAssets).values({
          diagnosisId: diagnosticoId,
          kind: "captura_movil",
          contentType: "image/jpeg",
          data: captura,
          sha256: (await import("node:crypto")).createHash("sha256").update(captura).digest("hex"),
          width: 390,
          height: 844,
          capturedAt: new Date(),
        });
      }
      const negados = r.length - r.filter(Boolean).length;
      return { valor: true, detalle: `${r.filter(Boolean).length} sitios a 390×844${captura ? " · captura guardada" : ""}${negados ? ` · ${negados} no se dejaron abrir` : ""}` };
    });
  } else {
    b.pasos.push({ paso: "Render móvil y posición de botones", estado: "omitido", hora: hora(), detalle: cloudflare ? "Sin sitio que renderizar" : "Falta la llave de Cloudflare" });
  }

  // 6) Velocidad en celular (PageSpeed Insights).
  if (pagespeed && comparados.some((c) => c.sitio?.ok)) {
    await b.paso("Velocidad en celular (PageSpeed)", async () => {
      const objetivos = comparados.filter((c) => c.sitio?.ok);
      const r = await Promise.all(objetivos.map((c) => cargaMovil(pagespeed.apiKey, c.sitio!.urlFinal ?? c.sitio!.url, organizacionId).catch(() => null)));
      objetivos.forEach((c, i) => (c.lcpMs = r[i]));
      return { valor: true, detalle: `${r.filter((x) => x !== null).length} mediciones` };
    });
  } else {
    b.pasos.push({ paso: "Velocidad en celular (PageSpeed)", estado: "omitido", hora: hora(), detalle: pagespeed ? "Sin sitio que medir" : "Falta la llave de PageSpeed" });
  }

  // 7) Reglas (y el modelo, si hay llave, para leer tratamientos y precios con su fragmento).
  const hallazgos = await b.paso("Reglas y redacción de hallazgos", async () => {
    if (modelo && sitioNegocio?.ok && sitioNegocio.texto && !sitioNegocio.sinIa) {
      const extra = await extraerConModelo({ pasarela: modelo.pasarela, apiKey: modelo.apiKey, modelo: modelo.modelo }, sitioNegocio.texto, organizacionId).catch(() => null);
      if (extra) {
        sitioNegocio.tratamientos.mencionados = [...new Set([...sitioNegocio.tratamientos.mencionados, ...extra.tratamientos.map((t) => t.nombre.toLowerCase())])];
        if (!sitioNegocio.precios.hay && extra.precios[0]) {
          const p = extra.precios[0];
          const tipo = (["Precios", "Financiamiento", "Precio de valoración"] as const).find((t) => t === p.tipo) ?? "Precios";
          sitioNegocio.precios = { hay: true, tipo, evidencia: { url: sitioNegocio.url, fragmento: p.fragmento } };
        }
      }
    }
    clasificarMedicion(comparados);
    const r = evaluar(comparados[0], comparados.slice(1), fechaCorta.format(new Date()), giro);
    const ops = r.filter((h) => h.tipo === "oportunidad").length;
    return { valor: r, detalle: `${ops} oportunidades · ${r.length - ops} fortalezas` };
  });

  // Guarda hechos por sitio (sin el texto completo) y los hallazgos (la revisión empieza de cero).
  await db.delete(schema.siteAudits).where(eq(schema.siteAudits.diagnosisId, diagnosticoId));
  const auditorias = comparados
    .map((c, i) => ({ c, competidor: i === 0 ? null : competidores[i - 1] }))
    .filter(({ c }) => c.sitio)
    .map(({ c, competidor }) => {
      const { texto: _texto, ...hechos } = c.sitio!;
      void _texto;
      return {
        diagnosisId: diagnosticoId,
        competitorId: competidor?.id ?? null,
        url: c.sitio!.url,
        status: c.sitio!.ok ? "listo" : "error",
        facts: { ...hechos, render: c.render ?? null, medicionTipo: c.medicion ?? null } as Record<string, unknown>,
        pagespeed: typeof c.lcpMs === "number" ? { lcpMs: c.lcpMs } : null,
        error: c.sitio!.error ?? null,
        fetchedAt: new Date(c.sitio!.leidoEn),
      };
    });
  if (auditorias.length) await db.insert(schema.siteAudits).values(auditorias);

  await db.insert(schema.findingCatalog).values(CATALOGO.map((c) => ({ code: c.codigo, title: c.titulo, rule: c.regla, origin: "sitio" as const, template: c.titulo, methodVersion: METODO }))).onConflictDoNothing();
  await db.delete(schema.findings).where(eq(schema.findings.diagnosisId, diagnosticoId));
  if (hallazgos?.length) {
    const prioridad = { alta: 1, media: 2, baja: 3 } as const;
    await db.insert(schema.findings).values(
      hallazgos.map((h) => ({
        diagnosisId: diagnosticoId,
        code: h.codigo,
        origin: "sitio" as const,
        tipo: h.tipo,
        priority: h.prioridad ? prioridad[h.prioridad] : null,
        evidence: h.evidencia,
        partes: h.partes as unknown as Record<string, string>,
      })),
    );
  }

  await b.guardar({
    terminado: hora(),
    conteoRadio: grupo ? (grupo.conteoDenue || grupo.conteoUnicos) : null,
    fuenteConteo: grupo ? (grupo.conteoDenue ? "INEGI" : "Overture") : null,
    ediciones: grupo?.ediciones ?? [],
    gruposSinSitio: grupo?.sinSitioCercanos ?? null,
  });
  await db
    .update(schema.diagnoses)
    .set({ status: "en_revision", dataSources: ["sitio", "abiertos"], approvedAt: null, approvedBy: null, updatedAt: new Date() })
    .where(and(eq(schema.diagnoses.id, diagnosticoId), inArray(schema.diagnoses.status, ["borrador", "en_revision"])));
}
