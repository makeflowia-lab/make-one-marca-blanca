"use client";

import { useActionState } from "react";
import { guardarPresupuestoMapa, type EstadoPresupuesto } from "../acciones";

export function FormularioPresupuesto({ actual }: { actual: number }) {
  const [estado, accion, enviando] = useActionState<EstadoPresupuesto, FormData>(guardarPresupuestoMapa, null);
  return (
    <form action={accion} className="row" style={{ alignItems: "flex-end" }}>
      <div className="field">
        <label htmlFor="presupuesto">Presupuesto mensual de Make One (tiles)</label>
        <input id="presupuesto" name="presupuesto" inputMode="numeric" defaultValue={actual} className="input input--mono" style={{ width: 200 }} />
      </div>
      <button type="submit" className="btn btn--primary" disabled={enviando}>
        {enviando ? "Guardando…" : "Guardar"}
      </button>
      {estado ? (
        <p role="status" className={estado.ok ? "aviso-ok" : "aviso-error"} style={{ flexBasis: "100%" }}>
          {estado.mensaje}
        </p>
      ) : null}
    </form>
  );
}
