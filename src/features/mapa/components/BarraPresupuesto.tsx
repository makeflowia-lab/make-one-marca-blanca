import type { PresupuestoMapa } from "../presupuesto";

const TEXTO = {
  normal: "El mapa carga normal.",
  aviso: "Aviso: se pasó el 70 % del presupuesto del mes. El mapa sigue cargando.",
  pausa: "Mapa en pausa hasta el día 1 (UTC): se llegó al presupuesto del mes. El resto de Make One funciona igual.",
};

// Fila de uso con el estilo del panel "Uso del mes" del prototipo.
export function BarraPresupuesto({ p }: { p: PresupuestoMapa }) {
  const clase = p.estado === "pausa" ? "fill--bad" : p.estado === "aviso" ? "fill--warn" : "";
  return (
    <div className="usage">
      <div className="usage__row">
        <div className="usage__top">
          <span>Mapa de CARTO, tiles este mes</span>
          <span>
            {p.usados.toLocaleString("en-US")} / {p.presupuesto.toLocaleString("en-US")} · {p.porcentaje}%
          </span>
        </div>
        <div className="track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.porcentaje} aria-label="Uso del presupuesto del mapa">
          <div className={`fill ${clase}`} style={{ width: `${p.porcentaje}%` }} />
        </div>
      </div>
      <p className={p.estado === "normal" ? "muted" : p.estado === "aviso" ? "muted" : "aviso-error"} style={p.estado === "aviso" ? { color: "var(--warn-text)" } : undefined}>
        {TEXTO[p.estado]}
      </p>
    </div>
  );
}
