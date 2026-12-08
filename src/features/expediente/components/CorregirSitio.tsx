"use client";

import { useActionState } from "react";
import { actualizarSitioWeb, type Resultado } from "@/features/diagnosticos/revision";

export function CorregirSitio({ diagnosticoId, actual }: { diagnosticoId: string; actual: string | null }) {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(actualizarSitioWeb, null);
  return (
    <details>
      <summary className="muted" style={{ cursor: "pointer" }}>
        Corregir sitio web
      </summary>
      <form action={accion} className="row" style={{ marginTop: 8 }}>
        <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
        <input name="sitioWeb" className="input input--mono" defaultValue={actual ?? ""} placeholder="clinica.mx · vacío si no tiene" style={{ minHeight: 36, maxWidth: 320 }} />
        <button className="btn" style={{ minHeight: 36 }} disabled={enviando}>
          Guardar
        </button>
        {r ? <span className={r.ok ? "aviso-ok" : "aviso-error"}>{r.mensaje}</span> : null}
      </form>
    </details>
  );
}
