import type { Comparacion } from "@/features/analisis/reglas";
import type { Competidor } from "@/features/diagnosticos/expediente";
import { excluirCompetidor, restaurarCompetidor } from "@/features/diagnosticos/revision";
import { AgregarCompetidor } from "./AgregarCompetidor";

const km = (m: number | null) => (m === null ? "—" : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

// Pestaña "Competencia": la matriz de hechos (brecha solo cuando la mayoría tiene algo que el negocio
// no) y el manejo del grupo: excluir con razón escrita o agregar uno que nombre el dueño. No se reordena.
export function Competencia({
  diagnosticoId,
  comparacion,
  competidores,
  editable,
}: {
  diagnosticoId: string;
  comparacion: Comparacion | null;
  competidores: Competidor[];
  editable: boolean;
}) {
  const activos = competidores.filter((c) => !c.excluded);
  return (
    <div style={{ display: "grid", gap: 24 }}>
      {comparacion && comparacion.filas.length ? (
        <div style={{ display: "grid", gap: 12 }}>
          <div className="tally" role="list">
            <div role="listitem">
              <span className="v">{comparacion.ventajas}</span>
              <span className="l">ventajas</span>
            </div>
            <div role="listitem">
              <span className="v">{comparacion.brechas}</span>
              <span className="l">brechas</span>
            </div>
            <div role="listitem">
              <span className="v">{comparacion.iguales}</span>
              <span className="l">factores iguales</span>
            </div>
            <div role="listitem">
              <span className="v">{comparacion.conSitio}</span>
              <span className="l">sitios del grupo leídos</span>
            </div>
          </div>
          <div className="panel">
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Factor</th>
                    <th>Su negocio</th>
                    {activos.map((c) => (
                      <th key={c.id}>{c.letra}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparacion.filas.map((f) => (
                    <tr key={f.clave} className="vacia">
                      <td>{f.factor}</td>
                      {f.celdas.map((c, i) => (
                        <td key={c.clave} style={i === 0 ? { fontWeight: 500 } : undefined}>
                          {c.texto}
                          {i === 0 && f.marca ? (
                            <>
                              {" "}
                              <span className={f.marca === "brecha" ? "chip chip--warn" : "chip chip--acc"}>{f.marca === "brecha" ? "Brecha" : "Ventaja"}</span>
                            </>
                          ) : null}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="muted">Brecha: la mayoría del grupo lo tiene y el negocio no. Ventaja: el negocio lo tiene y la mayoría no. «—»: sin sitio propio o no se pudo leer.</p>
        </div>
      ) : (
        <p className="muted">La matriz aparece cuando termine el análisis.</p>
      )}

      <div className="panel">
        <div className="panel__head">
          <span className="panel__title">Grupo de comparación</span>
          <span className="muted">Por distancia · no se reordena</span>
        </div>
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th></th>
                <th>Negocio</th>
                <th>Sitio</th>
                <th>Distancia</th>
                <th>Origen</th>
                {editable ? <th></th> : null}
              </tr>
            </thead>
            <tbody>
              {competidores.length === 0 ? (
                <tr className="vacia">
                  <td colSpan={6} className="muted">
                    Sale al correr el análisis.
                  </td>
                </tr>
              ) : (
                competidores.map((c) => (
                  <tr key={c.id} className="vacia" style={c.excluded ? { opacity: 0.6 } : undefined}>
                    <td className="mono">{c.letra ?? "—"}</td>
                    <td>
                      {c.name}
                      {c.excluded ? <div className="muted">Excluido: {c.exclusionReason}</div> : null}
                    </td>
                    <td className="mono" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c.website?.replace(/^https?:\/\/(www\.)?/, "") ?? "—"}
                    </td>
                    <td className="num">{km(c.distanceM)}</td>
                    <td>{c.origin === "dueno" ? "Lo nombró el dueño" : c.openDataSource === "denue" ? "DENUE" : "Overture"}</td>
                    {editable ? (
                      <td>
                        {c.excluded ? (
                          <form action={restaurarCompetidor}>
                            <input type="hidden" name="competidorId" value={c.id} />
                            <button className="btn" style={{ minHeight: 30, fontSize: 13.5 }}>
                              Restaurar
                            </button>
                          </form>
                        ) : (
                          <details>
                            <summary className="btn" style={{ minHeight: 30, fontSize: 13.5, listStyle: "none" }}>
                              Excluir
                            </summary>
                            <form action={excluirCompetidor} className="row" style={{ marginTop: 6 }}>
                              <input type="hidden" name="competidorId" value={c.id} />
                              <input name="razon" className="input" placeholder="Razón: cadena, hospital, misma dueña…" required minLength={3} style={{ minHeight: 34, width: 240 }} />
                              <button className="btn" style={{ minHeight: 34, fontSize: 13.5 }}>
                                Excluir
                              </button>
                            </form>
                          </details>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {editable ? <AgregarCompetidor diagnosticoId={diagnosticoId} /> : null}
      <p className="muted">Al excluir o agregar, vuelve a correr el análisis para rehacer la matriz y los hallazgos.</p>
    </div>
  );
}
