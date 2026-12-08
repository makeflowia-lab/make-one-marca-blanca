"use client";

import { useActionState } from "react";
import { guardarAjustes, type Resultado } from "@/features/diagnosticos/revision";
import { MARCA } from "@/config/marca";

// Datos de tu empresa que salen en la sección "Propuesta" de cada informe.
export function FormularioAjustes({ whatsapp }: { whatsapp?: string }) {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(guardarAjustes, null);
  return (
    <form action={accion} className="row" style={{ alignItems: "flex-end" }}>
      <div className="field">
        <label htmlFor="whatsapp">WhatsApp de {MARCA.empresa}</label>
        <input id="whatsapp" name="whatsapp" inputMode="tel" className="input input--mono" defaultValue={whatsapp ? whatsapp.replace(/^52/, "") : ""} placeholder="961 000 0000" style={{ width: 200 }} />
      </div>
      <button className="btn btn--primary" disabled={enviando}>
        {enviando ? "Guardando…" : "Guardar"}
      </button>
      {r ? (
        <p className={r.ok ? "aviso-ok" : "aviso-error"} style={{ flexBasis: "100%" }}>
          {r.mensaje}
        </p>
      ) : null}
    </form>
  );
}
