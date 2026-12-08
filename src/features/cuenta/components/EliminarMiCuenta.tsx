"use client";

import { useActionState, useEffect, useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { eliminarMiCuenta, type ResultadoEliminar } from "../eliminar";
import { confirmacionValida, PALABRA_PARA_ELIMINAR } from "../confirmacion";

// El rojo que ya usa la app para errores (.aviso-error, .chip--bad y «Eliminar expediente»).
const ROJO = "#9d4a3f";
// La portada de la casa se ve una vez por pestaña (shared/components/Portada.tsx): al salir se vuelve a ver.
const CLAVE_PORTADA = "makeflow:portada";

type Props = {
  // Quien registró Make One borra la cuenta completa; cualquier otra persona, solo su acceso.
  titular: boolean;
  equipo: string;
  personas: number;
};

// «Eliminar mi cuenta» en Configuración: hay que escribir la palabra para confirmar. Al terminar se cierra la
// sesión y se llega a la entrada de Make One (su página de inicio sin sesión).
export function EliminarMiCuenta({ titular, equipo, personas }: Props) {
  const { signOut } = useClerk();
  const [abierto, setAbierto] = useState(false);
  const [palabra, setPalabra] = useState("");
  const [r, accion, enviando] = useActionState<ResultadoEliminar, FormData>(eliminarMiCuenta, null);
  const listo = r?.ok === true;

  useEffect(() => {
    if (!listo) return;
    void (async () => {
      try {
        sessionStorage.removeItem(CLAVE_PORTADA);
      } catch {
        // sin almacenamiento: no pasa nada
      }
      try {
        await Promise.race([signOut({ redirectUrl: "/entrar" }), new Promise((fin) => setTimeout(fin, 4000))]);
      } catch {
        // la cuenta ya no existe en Clerk; la entrada lo ve sin sesión
      }
      window.location.replace("/entrar");
    })();
  }, [listo, signOut]);

  const otras = personas - 1;

  if (!abierto) {
    return (
      <div className="row" style={{ justifyContent: "space-between" }}>
        <p className="muted" style={{ flex: "1 1 320px" }}>
          {titular
            ? "Borra la cuenta de Make One completa, con todos los expedientes y el acceso del equipo. No se puede deshacer."
            : `Borra tu acceso al equipo de ${equipo}. No se puede deshacer.`}
        </p>
        <button
          type="button"
          className="btn"
          style={{ borderColor: ROJO, color: ROJO }}
          onClick={() => {
            setPalabra("");
            setAbierto(true);
          }}
        >
          Eliminar mi cuenta
        </button>
      </div>
    );
  }

  return (
    <form action={accion} style={{ display: "grid", gap: 12 }}>
      {titular ? (
        <p>
          Se borra la cuenta de Make One de <strong>{equipo}</strong> con todo lo registrado: los expedientes con su análisis, hallazgos,
          capturas y notas; los informes publicados (sus enlaces dejarán de abrir); las revisiones SEO; las llaves de proveedores guardadas,
          los ajustes y el uso del mes; las invitaciones
          {otras > 0 ? ` y el acceso de ${otras === 1 ? "la otra persona" : `las otras ${otras} personas`} del equipo` : ""}.
        </p>
      ) : (
        <p>
          Se borra tu acceso al equipo de <strong>{equipo}</strong>. Los expedientes que capturaste se quedan en el equipo, sin tu nombre.
        </p>
      )}
      <p>
        También se borra tu inicio de sesión en Make One. Las zonas de datos abiertos cargadas (INEGI · DENUE y Overture) no son de la cuenta
        y se quedan.
      </p>
      <p className="aviso-error">Esta acción no se puede deshacer.</p>
      <p>
        Antes de eliminar, descarga tus datos:{" "}
        <a href="/api/descargas?seccion=todo" className="link" download>
          todo en un Excel
        </a>{" "}
        (expedientes, hallazgos, competencia, conversaciones, análisis SEO, costos y equipo). Después de eliminar ya no se pueden recuperar.
      </p>
      <div className="field">
        <label htmlFor="eliminar-palabra">Escribe {PALABRA_PARA_ELIMINAR} para confirmar</label>
        <input
          id="eliminar-palabra"
          name="palabra"
          className="input input--mono"
          autoComplete="off"
          value={palabra}
          onChange={(e) => setPalabra(e.target.value)}
          disabled={enviando || listo}
        />
      </div>
      {r && !r.ok ? <p className="aviso-error">{r.mensaje}</p> : null}
      {listo ? <p className="aviso-ok">{r?.mensaje ?? "Tu cuenta se eliminó."} Cerrando la sesión…</p> : null}
      <div className="row">
        <button type="button" className="btn" onClick={() => setAbierto(false)} disabled={enviando || listo}>
          Cancelar
        </button>
        <button className="btn" style={{ borderColor: ROJO, color: ROJO }} disabled={!confirmacionValida(palabra) || enviando || listo}>
          {enviando ? "Eliminando…" : "Eliminar mi cuenta"}
        </button>
      </div>
    </form>
  );
}
