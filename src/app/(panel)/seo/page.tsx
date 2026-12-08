import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { listarExpedientes } from "@/features/diagnosticos/servicio";
import { folio, fecha } from "@/features/diagnosticos/formato";
import { FormularioSeo } from "@/features/seo/components/FormularioSeo";
import type { ResultadoSeo } from "@/features/seo/motor";

export const metadata = { title: "Análisis SEO" };

const dominio = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

export default async function Seo({ searchParams }: { searchParams: Promise<{ expediente?: string }> }) {
  const [sesion, sp] = await Promise.all([exigirSesion(), searchParams]);
  const [analisis, expedientes] = await Promise.all([
    db.select().from(schema.seoAudits).where(eq(schema.seoAudits.organizationId, sesion.organizacionId)).orderBy(desc(schema.seoAudits.createdAt)).limit(100),
    listarExpedientes(sesion.organizacionId, 300),
  ]);
  const opciones = expedientes.map((e) => ({
    id: e.id,
    etiqueta: `${folio(e.folio)} · ${e.negocio}`,
    sitio: e.sitioWeb ? dominio(e.sitioWeb) : null,
    palabra: [e.busqueda, e.ciudad ? `en ${e.ciudad}` : null].filter(Boolean).join(" "),
  }));

  return (
    <section className="view" aria-labelledby="h-seo">
      <Encabezado kicker="05 · Análisis SEO" titulo="Posicionamiento de páginas web">
        <a href="/api/descargas?seccion=seo" className="btn" download>
          Lista en Excel
        </a>
      </Encabezado>
      <div className="grid2">
        <FormularioSeo expedientes={opciones} inicial={sp.expediente} />
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Qué revisa</span>
          </div>
          <div className="panel__body">
            <ol className="steps">
              {[
                ["Que los buscadores la lean", "https, mapa del sitio, robots.txt, «noindex», canónica y enlaces rotos"],
                ["Contenido", "títulos, descripciones, H1, la búsqueda que le interesa, su ciudad y páginas por servicio"],
                ["Estructura", "versión para celular, texto alternativo, enlaces internos e idioma"],
                ["Negocio local", "datos estructurados, nombre, dirección, teléfono y horario"],
                ["Velocidad", "respuesta del servidor; LCP y CLS con la llave de PageSpeed"],
                ["Compartir en redes", "vista previa en WhatsApp y Facebook, e icono del sitio"],
              ].map(([t, d]) => (
                <li key={t} className="done">
                  <i />
                  <span>
                    {t}
                    <span className="muted"> · {d}</span>
                  </span>
                  <span className="t" />
                </li>
              ))}
            </ol>
            <p className="muted">
              Recorre hasta 8 páginas del sitio. No mide su lugar en Google ni sus visitas: eso requiere acceso a su Search Console. Nadie puede garantizar el
              primer lugar; estas mejoras ayudan a que los buscadores entiendan su página.
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <span className="panel__title">Análisis</span>
        </div>
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Página</th>
                <th>Búsqueda</th>
                <th>Fecha</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {analisis.length === 0 ? (
                <tr className="vacia">
                  <td colSpan={4} className="muted">
                    Todavía no hay análisis.
                  </td>
                </tr>
              ) : (
                analisis.map((a) => {
                  const r = a.result as unknown as Partial<ResultadoSeo>;
                  const cuenta = (e: string) => (r.revisiones ?? []).filter((x) => x.estado === e).length;
                  return (
                    <tr key={a.id} className="vacia">
                      <td className="mono">
                        <Link href={`/seo/${a.id}`} className="link">
                          {dominio(a.url)}
                        </Link>
                      </td>
                      <td>{a.keyword ?? "—"}</td>
                      <td className="num">{fecha(a.createdAt)}</td>
                      <td>
                        {a.status === "listo" ? (
                          <span className="row" style={{ gap: 6 }}>
                            <span className="chip chip--acc">{cuenta("bien")} bien</span>
                            <span className="chip chip--warn">{cuenta("mejorar")} mejorar</span>
                            <span className="chip chip--bad">{cuenta("falta")} faltan</span>
                          </span>
                        ) : a.status === "error" ? (
                          <span className="aviso-error">{a.error}</span>
                        ) : (
                          <span className="muted">analizando…</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
