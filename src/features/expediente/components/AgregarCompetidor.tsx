"use client";

import { useActionState } from "react";
import { agregarCompetidor, type Resultado } from "@/features/diagnosticos/revision";

export function AgregarCompetidor({ diagnosticoId }: { diagnosticoId: string }) {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(agregarCompetidor, null);
  return (
    <form action={accion} className="panel">
      <div className="panel__head">
        <span className="panel__title">Agregar un competidor que nombre el dueño</span>
      </div>
      <div className="panel__body">
        <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ flex: "1 1 220px" }}>
            <label htmlFor="c-nombre">Nombre</label>
            <input id="c-nombre" name="nombre" className="input" required minLength={2} />
          </div>
          <div className="field" style={{ flex: "1 1 220px" }}>
            <label htmlFor="c-sitio">Sitio web</label>
            <input id="c-sitio" name="sitio" className="input input--mono" placeholder="clinica.mx" required />
          </div>
          <button className="btn" disabled={enviando}>
            {enviando ? "Agregando…" : "Agregar"}
          </button>
        </div>
        {r ? <p className={r.ok ? "aviso-ok" : "aviso-error"}>{r.mensaje}</p> : null}
      </div>
    </form>
  );
}
