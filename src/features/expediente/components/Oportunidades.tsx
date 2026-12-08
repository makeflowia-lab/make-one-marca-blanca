import { revisarHallazgo } from "@/features/diagnosticos/revision";
import { ETIQUETA_PRIORIDAD, textoDe, type HallazgoGuardado } from "@/features/diagnosticos/expediente";

const boton = { minHeight: 30, fontSize: 13.5, padding: "0 10px" } as const;

function Acciones({ h, editable }: { h: HallazgoGuardado; editable: boolean }) {
  if (!editable) return null;
  return (
    <div className="acts">
      <form action={revisarHallazgo} className="acts">
        <input type="hidden" name="hallazgoId" value={h.id} />
        {h.status !== "aprobado" ? (
          <button className="btn btn--primary" style={boton} name="accion" value="aprobar">
            Aprobar
          </button>
        ) : null}
        {h.status !== "descartado" ? (
          <button className="btn" style={boton} name="accion" value="ocultar">
            Ocultar
          </button>
        ) : null}
        {h.status !== "detectado" ? (
          <button className="btn" style={boton} name="accion" value="restaurar">
            Volver a revisar
          </button>
        ) : null}
      </form>
      <details>
        <summary className="btn" style={{ ...boton, listStyle: "none" }}>
          Editar texto
        </summary>
        <form action={revisarHallazgo} style={{ display: "grid", gap: 8, marginTop: 8, minWidth: "min(520px, 80vw)" }}>
          <input type="hidden" name="hallazgoId" value={h.id} />
          <input type="hidden" name="accion" value="aprobar" />
          <textarea name="texto" className="input" defaultValue={textoDe(h)} rows={3} maxLength={400} style={{ padding: 10, minHeight: 80 }} />
          <button className="btn btn--primary" style={{ ...boton, justifySelf: "start" }}>
            Guardar y aprobar
          </button>
        </form>
      </details>
    </div>
  );
}

// Pestaña "Oportunidades" del prototipo: cada una con su folio, prioridad escrita y acciones.
export function Oportunidades({ oportunidades, fortalezas, editable }: { oportunidades: HallazgoGuardado[]; fortalezas: HallazgoGuardado[]; editable: boolean }) {
  const porAprobar = [...oportunidades, ...fortalezas].filter((h) => h.status === "detectado").length;
  const chipEstado = (h: HallazgoGuardado) =>
    h.status === "aprobado" ? <span className="chip chip--acc">Aprobado</span> : h.status === "descartado" ? <span className="chip">Oculto</span> : <span className="chip chip--warn">Por revisar</span>;

  if (!oportunidades.length && !fortalezas.length) {
    return <p className="muted">Las oportunidades salen de las reglas del catálogo cuando termine el análisis.</p>;
  }
  let folio = 0;
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div>
        <div className="spread" style={{ marginBottom: 12 }}>
          <h2>{porAprobar ? `${porAprobar} hallazgos por revisar` : "Todo revisado"}</h2>
          <span className="muted">Nada llega al dueño sin su aprobación</span>
        </div>
        <ol className="ops">
          {oportunidades.map((h) => {
            const id = h.status === "descartado" ? "—" : `OP-${String(++folio).padStart(2, "0")}`;
            const prioridad = ETIQUETA_PRIORIDAD[h.priority ?? 3];
            return (
              <li key={h.id} style={h.status === "descartado" ? { opacity: 0.6 } : undefined}>
                <span className="id">{id}</span>
                <div className="body">
                  <div className="row">
                    <span className={`chip${prioridad === "alta" ? " chip--acc" : ""}`}>{prioridad[0].toUpperCase() + prioridad.slice(1)}</span>
                    <span className="chip">{h.partes.categoria}</span>
                    <span className="chip">{h.partes.certeza}</span>
                    <span className="chip">{h.code}</span>
                    {chipEstado(h)}
                  </div>
                  <p>{textoDe(h)}</p>
                  <details>
                    <summary className="muted" style={{ cursor: "pointer" }}>
                      Evidencia y las siete partes
                    </summary>
                    <div className="confirm" style={{ border: 0, padding: "8px 0 0" }}>
                      <dl>
                        {(
                          [
                            ["Evidencia", h.partes.evidencia],
                            ["Por qué importa", h.partes.porQue],
                            ["Oportunidad", h.partes.oportunidad],
                            ["Acción posible", `${h.partes.accion} Quién: ${h.partes.quien} · esfuerzo ${h.partes.esfuerzo}.`],
                            ["Qué no significa", h.partes.noSignifica],
                          ] as const
                        ).map(([k, v]) => (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </details>
                  <Acciones h={h} editable={editable} />
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {fortalezas.length ? (
        <div>
          <div className="spread" style={{ marginBottom: 12 }}>
            <h2>Lo que ya hace bien</h2>
            <span className="muted">Van antes que las oportunidades en el informe</span>
          </div>
          <ol className="ops">
            {fortalezas.map((h, i) => (
              <li key={h.id} style={h.status === "descartado" ? { opacity: 0.6 } : undefined}>
                <span className="id">F-{String(i + 1).padStart(2, "0")}</span>
                <div className="body">
                  <div className="row">
                    <span className="chip chip--acc">Fortaleza</span>
                    {chipEstado(h)}
                  </div>
                  <p>{textoDe(h)}</p>
                  <p className="muted">{h.partes.evidencia}</p>
                  <Acciones h={h} editable={editable} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="muted">Todos los hallazgos salen del sitio y de datos abiertos; el texto se puede editar antes de aprobar.</p>
    </div>
  );
}
