"use client";

import { useActionState } from "react";
import type { Proveedor } from "../catalogo";
import { guardarProveedor, quitarProveedor, type EstadoFormulario } from "../acciones";

type Props = {
  proveedor: Proveedor;
  configurado: boolean;
  pistas: Record<string, string>;
};

export function FormularioProveedor({ proveedor, configurado, pistas }: Props) {
  const [estado, accion, enviando] = useActionState<EstadoFormulario, FormData>(guardarProveedor, null);

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <form action={accion} style={{ display: "grid", gap: 10 }} autoComplete="off">
        <input type="hidden" name="proveedor" value={proveedor.id} />
        {proveedor.campos.map((campo) => {
          const id = `${proveedor.id}-${campo.clave}`;
          const guardado = pistas[campo.clave];
          return (
            <div key={campo.clave} className="field">
              <label htmlFor={id}>
                {campo.etiqueta}
                {campo.opcional ? " · opcional" : ""}
              </label>
              {campo.opciones ? (
                <select id={id} name={campo.clave} defaultValue={guardado ?? campo.opciones[0]?.valor} className="input">
                  {campo.opciones.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.etiqueta}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={campo.clave}
                  type={campo.secreto ? "password" : "text"}
                  defaultValue={campo.secreto ? "" : guardado}
                  placeholder={campo.secreto && guardado ? `${guardado} · vacío = conservar` : campo.ayuda}
                  spellCheck={false}
                  autoComplete="off"
                  className="input input--mono"
                />
              )}
            </div>
          );
        })}
        <div className="row">
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            {enviando ? "Guardando…" : configurado ? "Actualizar" : "Guardar"}
          </button>
          {estado ? (
            <p role="status" className={estado.ok ? "aviso-ok" : "aviso-error"}>
              {estado.mensaje}
            </p>
          ) : null}
        </div>
      </form>
      {configurado ? (
        <form action={quitarProveedor}>
          <input type="hidden" name="proveedor" value={proveedor.id} />
          <button type="submit" className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer" }}>
            Quitar esta llave
          </button>
        </form>
      ) : null}
    </div>
  );
}
