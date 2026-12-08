"use client";

import { useActionState } from "react";
import { invitar, type Resultado } from "../equipo";

export function FormularioInvitar() {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(invitar, null);
  return (
    <form action={accion} className="row" style={{ alignItems: "flex-end" }}>
      <div className="field" style={{ flex: "1 1 240px" }}>
        <label htmlFor="inv-correo">Correo de Google</label>
        <input id="inv-correo" name="correo" type="email" className="input input--mono" placeholder="persona@gmail.com" required />
      </div>
      <div className="field">
        <label htmlFor="inv-rol">Rol</label>
        <select id="inv-rol" name="rol" className="input" defaultValue="operador">
          <option value="operador">Operador</option>
          <option value="dueno">Dueño</option>
        </select>
      </div>
      <button className="btn btn--primary" disabled={enviando}>
        {enviando ? "Invitando…" : "Invitar"}
      </button>
      {r ? (
        <p className={r.ok ? "aviso-ok" : "aviso-error"} style={{ flexBasis: "100%" }}>
          {r.mensaje}
        </p>
      ) : null}
    </form>
  );
}
