import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { cargarExpediente, planDe, textoDe } from "@/features/diagnosticos/expediente";
import { CLASE_ESTADO, ETIQUETA_ESTADO, fecha, folio } from "@/features/diagnosticos/formato";
import { llavePublica, estadoProveedores } from "@/features/proveedores/servicio";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";
import { PanelAnalisis } from "@/features/expediente/components/PanelAnalisis";
import { OjoDeDios } from "@/features/expediente/components/OjoDeDios";
import { AccionesExpediente } from "@/features/expediente/components/AccionesExpediente";
import { Oportunidades } from "@/features/expediente/components/Oportunidades";
import { Competencia } from "@/features/expediente/components/Competencia";
import { SitioWeb } from "@/features/expediente/components/SitioWeb";
import { Conversacion } from "@/features/expediente/components/Conversacion";
import { CorregirSitio } from "@/features/expediente/components/CorregirSitio";
import { DescargasInforme } from "@/features/expediente/components/DescargasInforme";
import { datosMiUbicacion } from "@/features/expediente/mi-ubicacion";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";

// Pestañas del expediente, en el orden del prototipo. "Mi ubicación" (allá "Ojo de Dios"; el dueño
// le cambió el nombre el 1-oct-2026) abre por defecto, como allá.
const PESTANAS = [
  { id: "resumen", etiqueta: "Resumen" },
  { id: "ojo", etiqueta: "Mi ubicación" },
  { id: "oportunidades", etiqueta: "Oportunidades" },
  { id: "competencia", etiqueta: "Competencia" },
  { id: "sitio", etiqueta: "Sitio web" },
  { id: "plan", etiqueta: "Plan" },
  { id: "conversacion", etiqueta: "Conversación" },
  { id: "descargas", etiqueta: "Descargas" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

export const metadata = { title: "Expediente" };
// "Analizar este negocio" y "Analizar con N km" arrancan el análisis en segundo plano desde esta página.
export const maxDuration = 300;

export default async function PaginaExpediente({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pestana?: string }>;
}) {
  const [{ id }, { pestana: pedida }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const sesion = await exigirSesion();
  const e = await cargarExpediente({ organizacionId: sesion.organizacionId, id });
  if (!e) notFound();
  const { d, n } = e;
  const pestana: Pestana = PESTANAS.some((p) => p.id === pedida) ? (pedida as Pestana) : e.comparacion ? "ojo" : "resumen";
  const km = d.radiusM / 1000;
  const editable = d.status === "en_revision";
  const pendientes = [...e.oportunidades, ...e.fortalezas].filter((h) => h.status === "detectado").length;
  const aprobadas = e.oportunidades.filter((h) => h.status === "aprobado");
  const fortalezasAprobadas = e.fortalezas.filter((h) => h.status === "aprobado");
  // Un informe que ya se publicó (tiene enlace, aunque hoy esté cerrado) solo lo elimina el dueño
  // (eliminarExpediente lo vuelve a revisar en el servidor).
  const puedeEliminar = sesion.rol === "dueno" || (d.status !== "publicado" && !d.shareToken);

  const [llave, mapa, proveedores, ubicacion, origen] = await Promise.all([
    llavePublica(sesion.organizacionId, "carto_basemaps"),
    estadoPresupuestoMapa(sesion.organizacionId),
    estadoProveedores(sesion.organizacionId),
    pestana === "ojo" ? datosMiUbicacion(sesion.organizacionId, e) : null,
    d.origenId ? db.select({ id: schema.diagnoses.id, folio: schema.diagnoses.folio }).from(schema.diagnoses).where(eq(schema.diagnoses.id, d.origenId)).limit(1) : [],
  ]);
  const hay = (p: string) => proveedores.some((x) => x.id === p && x.configurado);
  // Lo que no se hace sin llave (todo opcional: el sitio se lee y las reglas corren igual).
  const faltantes = [
    !hay("cloudflare_browser_run") && "la captura móvil y la posición de los botones (Cloudflare)",
    !hay("google_pagespeed") && "la velocidad en celular (PageSpeed)",
    !hay("modelo_lenguaje") && "la lectura de tratamientos y precios con modelo de lenguaje",
  ].filter(Boolean) as string[];

  return (
    <section className="view" aria-labelledby="h-exp">
      <Encabezado
        kicker={
          <>
            03 · Expediente <span className="mono">{folio(d.folio)}</span>
          </>
        }
        titulo={n.name}
        bajada={
          <div className="row">
            <span className="muted">{[n.city, n.giroLabel ? n.giroLabel[0].toUpperCase() + n.giroLabel.slice(1) : null, `búsqueda «${d.customerQuery}», ${km} km`].filter(Boolean).join(" · ")}</span>
            <span className={CLASE_ESTADO[d.status]}>{ETIQUETA_ESTADO[d.status]}</span>
            {d.status === "publicado" ? <span className="muted">{e.vistas} aperturas</span> : null}
            {origen[0] ? (
              <Link href={`/expedientes/${origen[0].id}?pestana=ojo`} className="link">
                Salió del entorno de {folio(origen[0].folio)}
              </Link>
            ) : null}
          </div>
        }
      >
        <AccionesExpediente
          diagnosticoId={d.id}
          estado={d.status}
          token={d.shareToken}
          pendientes={pendientes}
          puedeEliminar={puedeEliminar}
        />
      </Encabezado>

      <nav className="subtabs" aria-label="Pestañas del expediente">
        {PESTANAS.map((p) => (
          <Link key={p.id} href={`/expedientes/${d.id}?pestana=${p.id}`} aria-current={p.id === pestana ? "page" : undefined} scroll={false}>
            {p.etiqueta}
            {p.id === "oportunidades" && pendientes ? ` · ${pendientes}` : ""}
          </Link>
        ))}
      </nav>

      {pestana === "resumen" ? (
        <div className="grid2">
          <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
            <div className="tally" role="list">
              <div role="listitem">
                <span className="v">{e.comparacion ? e.oportunidades.filter((h) => h.status !== "descartado").length : "—"}</span>
                <span className="l">oportunidades</span>
              </div>
              <div role="listitem">
                <span className="v">{e.comparacion ? e.fortalezas.filter((h) => h.status !== "descartado").length : "—"}</span>
                <span className="l">fortalezas</span>
              </div>
              <div role="listitem">
                <span className="v">{e.comparacion ? `${e.comparacion.ventajas} · ${e.comparacion.brechas} · ${e.comparacion.iguales}` : "—"}</span>
                <span className="l">ventaja · brechas · iguales</span>
              </div>
              <div role="listitem">
                <span className="v">{d.analysis.conteoRadio ?? "—"}</span>
                <span className="l">
                  {e.giro.plural} a {km} km{d.analysis.fuenteConteo ? ` · ${d.analysis.fuenteConteo}` : ""}
                </span>
              </div>
            </div>
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Datos del negocio</span>
                <span className="muted">{fecha(d.createdAt)}</span>
              </div>
              <div className="panel__body">
                <div className="confirm" style={{ border: 0, padding: 0 }}>
                  <dl>
                    <div>
                      <dt>Nombre</dt>
                      <dd>{n.name}</dd>
                    </div>
                    <div>
                      <dt>Ciudad</dt>
                      <dd>{n.city ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Fuente</dt>
                      <dd>{n.openDataSource === "denue" ? "INEGI · DENUE" : n.openDataSource === "overture" ? "Overture Maps" : "Capturado a mano"}</dd>
                    </div>
                    <div>
                      <dt>Sitio web</dt>
                      <dd className="mono">
                        {n.website ? (
                          <a href={n.website} target="_blank" rel="noreferrer noopener" className="link">
                            {n.website.replace(/^https?:\/\//, "")}
                          </a>
                        ) : n.websiteRegistrado ? (
                          `No tiene (la registrada, ${n.websiteRegistrado.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}, no abre)`
                        ) : (
                          "No tiene o no se capturó"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Búsqueda</dt>
                      <dd>
                        «{d.customerQuery}», {km} km
                      </dd>
                    </div>
                  </dl>
                </div>
                {editable || d.status === "borrador" ? <CorregirSitio diagnosticoId={d.id} actual={n.website} /> : null}
              </div>
            </div>
          </div>
          <PanelAnalisis
            diagnosticoId={d.id}
            folio={folio(d.folio)}
            log={d.analysis.log ?? []}
            iniciado={d.analysis.iniciado}
            terminado={d.analysis.terminado}
            puedeCorrer={d.status === "borrador" || d.status === "en_revision"}
            faltantes={faltantes}
          />
        </div>
      ) : null}

      {pestana === "ojo" && ubicacion ? (
        <OjoDeDios
          diagnosticoId={d.id}
          folio={folio(d.folio)}
          {...ubicacion}
          radioM={d.radiusM}
          llave={llave}
          pausado={mapa.estado === "pausa"}
          conteo={d.analysis.conteoRadio ?? null}
          plural={e.giro.plural}
          fuenteConteo={d.analysis.fuenteConteo === "Overture" ? "Overture Maps" : "el DENUE"}
          fuente={(d.analysis.ediciones ?? []).join(" · ") || "DENUE · Overture"}
        />
      ) : null}

      {pestana === "oportunidades" ? <Oportunidades oportunidades={e.oportunidades} fortalezas={e.fortalezas} editable={editable} /> : null}

      {pestana === "competencia" ? <Competencia diagnosticoId={d.id} comparacion={e.comparacion} competidores={e.competidores} editable={editable} /> : null}

      {pestana === "sitio" ? <SitioWeb negocio={e.negocio} capturaUrl={e.capturaId ? `/api/evidencia/${d.id}` : null} capturaFecha={e.capturaFecha} diagnosticoId={d.id} /> : null}

      {pestana === "plan" ? (
        aprobadas.length ? (
          <div className="panel">
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Plazo</th>
                    <th>Acción</th>
                    <th>Folio</th>
                    <th>Quién</th>
                    <th>Esfuerzo</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(planDe(aprobadas)).flatMap(([plazo, pasos]) =>
                    pasos.map((p, i) => (
                      <tr key={`${plazo}-${p.op}`} className="vacia">
                        <td>{i === 0 ? plazo : ""}</td>
                        <td>{p.accion}</td>
                        <td className="mono">{p.op}</td>
                        <td>{p.quien}</td>
                        <td>{p.esfuerzo}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="muted">El plan sale de las oportunidades aprobadas.</p>
        )
      ) : null}

      {pestana === "conversacion" ? <Conversacion diagnosticoId={d.id} notas={e.conversaciones} demoUrl={d.demoUrl} salud={e.giro.salud} /> : null}

      {pestana === "descargas" ? (
        <div className="grid2">
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Del informe</span>
              <span className="muted">{d.status === "publicado" ? "Publicado" : "Se habilitan al publicar"}</span>
            </div>
            <div className="panel__body">
              {d.status === "publicado" && d.shareToken ? (
                <DescargasInforme
                  diagnosticoId={d.id}
                  token={d.shareToken}
                  archivo={`diagnostico-${folio(d.folio).toLowerCase()}.pdf`}
                  negocio={n.name}
                  correo={proveedores.find((x) => x.id === "correo_gmail")?.pistas.usuario ?? null}
                  hayPdf={hay("cloudflare_browser_run")}
                />
              ) : (
                <p className="muted">Imprimir, enviar el PDF por correo y el plan en Excel se habilitan con el informe publicado.</p>
              )}
              <p className="muted">
                Aprobadas: {aprobadas.length} oportunidades y {fortalezasAprobadas.length} fortalezas.
                {aprobadas[0] ? ` La primera: «${textoDe(aprobadas[0])}»` : ""}
              </p>
            </div>
          </div>
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">De la operación</span>
            </div>
            <div className="panel__body">
              <a className="btn" href="/api/cartera">
                Cartera en Excel
              </a>
              <p className="muted">Folio, negocio, fechas, estado, aperturas y siguiente paso de todos los expedientes.</p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
