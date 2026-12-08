import Link from "next/link";
import type { PresupuestoMapa } from "@/features/mapa/presupuesto";
import { NAVEGADOR_SEGUNDOS_DIA } from "../limites";

const usd = (n: number) => `USD ${n.toFixed(2)}`;
const miles = (n: number) => n.toLocaleString("en-US");

function Fila({ etiqueta, valor, porcentaje, clase }: { etiqueta: string; valor: string; porcentaje?: number; clase?: string }) {
  return (
    <div className="usage__row">
      <div className="usage__top">
        <span>{etiqueta}</span>
        <span>{valor}</span>
      </div>
      {porcentaje !== undefined ? (
        <div className="track">
          <div className={`fill ${clase ?? ""}`} style={{ width: `${Math.min(100, porcentaje)}%` }} />
        </div>
      ) : null}
    </div>
  );
}

// Panel "Uso del mes · contra topes gratuitos" del prototipo, con las fuentes de Make One (sin Google Maps).
export function UsoDelMes({
  mapa,
  navegadorSegundosHoy,
  modeloUsd,
  costoMes,
}: {
  mapa: PresupuestoMapa;
  navegadorSegundosHoy: number;
  modeloUsd: number;
  costoMes: number;
}) {
  const claseMapa = mapa.estado === "pausa" ? "fill--bad" : mapa.estado === "aviso" ? "fill--warn" : "";
  const minutos = navegadorSegundosHoy / 60;
  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Uso del mes</span>
        <span className="muted">contra topes gratuitos</span>
      </div>
      <div className="panel__body usage">
        <Fila etiqueta="Mapa de CARTO, tiles" valor={`${miles(mapa.usados)} / ${miles(mapa.presupuesto)}`} porcentaje={mapa.porcentaje} clase={claseMapa} />
        <Fila
          etiqueta="Navegador automatizado, hoy"
          valor={`${minutos.toFixed(1)} / ${NAVEGADOR_SEGUNDOS_DIA / 60} min`}
          porcentaje={(navegadorSegundosHoy / NAVEGADOR_SEGUNDOS_DIA) * 100}
        />
        <Fila etiqueta="Modelo de lenguaje" valor={usd(modeloUsd)} />
        <p className="muted">
          Costo variable estimado del mes: {usd(costoMes)}.{" "}
          {mapa.estado === "pausa"
            ? "Mapa en pausa hasta el día 1 (UTC)."
            : `El mapa se pausa al llegar a ${miles(mapa.presupuesto)} tiles.`}{" "}
          <Link href="/costos" className="link">
            Detalle
          </Link>
        </p>
      </div>
    </div>
  );
}
