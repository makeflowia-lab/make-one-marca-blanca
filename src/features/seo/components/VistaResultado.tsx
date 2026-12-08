import Link from "next/link";
import { fecha, folio } from "@/features/diagnosticos/formato";
import type { ResultadoSeo } from "../motor";
import { CATEGORIAS, PUNTOS_COMPARABLES, type EstadoRevision } from "../reglas";
import { Refrescar } from "./Refrescar";
import { VolverAnalizar } from "./VolverAnalizar";
import { eliminarSeo } from "../acciones";
import { Encabezado } from "@/shared/components/Encabezado";
import type { schema } from "@/db";

const dominio = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const CHIP: Record<EstadoRevision, [string, string]> = {
  bien: ["chip chip--acc", "Bien"],
  mejorar: ["chip chip--warn", "Mejorar"],
  falta: ["chip chip--bad", "Falta"],
  sin_medir: ["chip", "Sin medir"],
};
const CORTO: Record<EstadoRevision, string> = { bien: "Sí", mejorar: "A medias", falta: "No", sin_medir: "—" };

// Resultado de un análisis SEO (menú 05): revisiones por categoría, comparación con el grupo y páginas revisadas.
export function VistaResultado({
  s,
  d,
  n,
}: {
  s: typeof schema.seoAudits.$inferSelect;
  d: typeof schema.diagnoses.$inferSelect | null;
  n: typeof schema.businesses.$inferSelect | null;
}) {
  const r = s.result as unknown as ResultadoSeo;
  const enCurso = s.status === "en_curso" && Date.now() - s.createdAt.getTime() < 6 * 60_000;
  const revisiones = r.revisiones ?? [];
  const cuenta = (e: EstadoRevision) => revisiones.filter((x) => x.estado === e).length;

  return (
    <section className="view" aria-labelledby="h-seo">
      <Refrescar activo={enCurso} />
      <Encabezado
        kicker={
          <>
            05 · Análisis SEO <span className="mono">{fecha(s.createdAt)}</span>
          </>
        }
        titulo={dominio(r.urlFinal ?? s.url)}
        bajada={
          <div className="row">
            <span className="muted">
              {[s.keyword ? `búsqueda «${s.keyword}»` : null, r.paginas ? `${r.paginas.length} páginas revisadas` : null].filter(Boolean).join(" · ")}
            </span>
            {d && n ? (
              <Link href={`/expedientes/${d.id}`} className="link">
                {folio(d.folio)} · {n.name}
              </Link>
            ) : null}
          </div>
        }
      >
        {s.status === "listo" ? (
          <a className="btn" href={`/api/seo/${s.id}/plan`}>
            Plan SEO en Excel
          </a>
        ) : null}
        {!enCurso ? <VolverAnalizar url={s.url} diagnosticoId={s.diagnosisId} palabraClave={s.keyword} /> : null}
      </Encabezado>

      {enCurso ? (
        <div className="panel">
          <div className="panel__body">
            <p>Analizando {dominio(s.url)}: portada, hasta 7 páginas internas, robots.txt, mapa del sitio y enlaces. Tarda de 20 segundos a un par de minutos.</p>
          </div>
        </div>
      ) : s.status === "error" || (s.status === "en_curso" && !enCurso) ? (
        <p className="aviso-error">{s.error ?? "El análisis no terminó. Vuelve a analizar."}</p>
      ) : (
        <>
          <div className="tally" role="list">
            <div role="listitem">
              <span className="v">{cuenta("bien")}</span>
              <span className="l">bien</span>
            </div>
            <div role="listitem">
              <span className="v">{cuenta("mejorar")}</span>
              <span className="l">por mejorar</span>
            </div>
            <div role="listitem">
              <span className="v">{cuenta("falta")}</span>
              <span className="l">faltan</span>
            </div>
            <div role="listitem">
              <span className="v">{r.paginas.length}</span>
              <span className="l">páginas revisadas</span>
            </div>
          </div>

          {CATEGORIAS.map((cat) => {
            const filas = revisiones.filter((x) => x.categoria === cat);
            if (!filas.length) return null;
            return (
              <div key={cat} className="panel">
                <div className="panel__head">
                  <span className="panel__title">{cat}</span>
                  <span className="muted">
                    {filas.filter((x) => x.estado === "bien").length} de {filas.length} bien
                  </span>
                </div>
                <div className="table-wrap">
                  <table className="t t--seo">
                    <tbody>
                      {filas.map((x) => (
                        <tr key={x.codigo} className="vacia">
                          <td>
                            {x.nombre}
                            {x.estado !== "bien" && x.estado !== "sin_medir" ? <div className="muted">Prioridad {x.prioridad}</div> : null}
                          </td>
                          <td>
                            <span className={CHIP[x.estado][0]}>{CHIP[x.estado][1]}</span>
                          </td>
                          <td>
                            {x.evidencia}
                            {x.estado !== "bien" ? (
                              <details style={{ marginTop: 4 }}>
                                <summary className="muted" style={{ cursor: "pointer" }}>
                                  Por qué importa y qué hacer
                                </summary>
                                <p style={{ marginTop: 6 }}>{x.porQue}</p>
                                <p style={{ marginTop: 4 }}>
                                  <b style={{ fontWeight: 500 }}>Acción:</b> {x.accion} <span className="muted">Quién: {x.quien} · esfuerzo {x.esfuerzo}.</span>
                                </p>
                              </details>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          {r.grupo?.length ? (
            <div className="panel">
              <div className="panel__head">
                <span className="panel__title">Frente a su grupo</span>
                <span className="muted">Portadas de los negocios del expediente</span>
              </div>
              <div className="table-wrap">
                <table className="t">
                  <thead>
                    <tr>
                      <th>Punto</th>
                      <th>Su página</th>
                      {r.grupo.map((g) => (
                        <th key={g.letra} title={g.nombre}>
                          {g.letra}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PUNTOS_COMPARABLES.filter((p) => revisiones.some((x) => x.codigo === p.codigo)).map((p) => {
                      const suyo = revisiones.find((x) => x.codigo === p.codigo)!.estado;
                      return (
                        <tr key={p.codigo} className="vacia">
                          <td>{p.nombre}</td>
                          <td>
                            <span className={CHIP[suyo][0]}>{CORTO[suyo]}</span>
                          </td>
                          {r.grupo.map((g) => (
                            <td key={g.letra}>{g.abre ? CORTO[g.estados[p.codigo] ?? "sin_medir"] : "no abre"}</td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="panel__body">
                <p className="muted">{r.grupo.map((g) => `${g.letra}: ${g.nombre} (${dominio(g.url)})`).join(" · ")}</p>
              </div>
            </div>
          ) : null}

          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Páginas revisadas</span>
              <span className="muted">{r.sitemap.url ? `El mapa del sitio lista ${r.sitemap.urls}` : "Sin mapa del sitio"}</span>
            </div>
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Página</th>
                    <th>Título</th>
                    <th>H1</th>
                    <th className="num">Palabras</th>
                    <th className="num">Respuesta</th>
                  </tr>
                </thead>
                <tbody>
                  {r.paginas.map((p) => (
                    <tr key={p.url} className="vacia">
                      <td className="mono" style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }}>
                        {dominio(p.url)}
                      </td>
                      <td>{p.titulo ?? <span className="aviso-error">sin título</span>}</td>
                      <td>{p.h1 ?? <span className="muted">—</span>}</td>
                      <td className="num">{p.palabras}</td>
                      <td className="num">{(p.ms / 1000).toFixed(1)} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="muted">
            Qué no medimos: su lugar en Google para cada persona, sus visitas y los enlaces de otros sitios hacia el suyo; eso requiere acceso a su Search
            Console. Nadie puede garantizar el primer lugar en Google.
          </p>
        </>
      )}

      <form action={eliminarSeo}>
        <input type="hidden" name="seoId" value={s.id} />
        <button className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer", color: "#9d4a3f" }}>
          Eliminar este análisis
        </button>
      </form>
    </section>
  );
}
