"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { cambiarEstado, publicarInforme, type Resultado } from "@/features/diagnosticos/revision";
import { EliminarExpediente } from "./EliminarExpediente";

// Botones del encabezado del expediente: Presentar y Publicar enlace (prototipo), más lo que la
// operación necesita después de publicar.
export function AccionesExpediente({
  diagnosticoId,
  estado,
  token,
  pendientes,
  puedeEliminar,
}: {
  diagnosticoId: string;
  estado: "borrador" | "en_revision" | "publicado" | "cerrado";
  token: string | null;
  pendientes: number;
  // Falso para un operador cuando el informe ya se publicó: el servidor también lo niega.
  puedeEliminar: boolean;
}) {
  const [resultado, publicar, publicando] = useActionState<Resultado, FormData>(publicarInforme, null);
  const [copiado, setCopiado] = useState(false);
  const enlace = token && typeof window !== "undefined" ? `${window.location.origin}/informe/${token}` : null;

  return (
    <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
      <div className="row">
        <Link href={`/presentacion/${diagnosticoId}`} className="btn">
          Presentar
        </Link>
        {estado === "publicado" && token ? (
          <>
            <a className="btn" href={`/informe/${token}`} target="_blank" rel="noreferrer">
              Ver informe
            </a>
            <button
              type="button"
              className="btn btn--primary"
              onClick={async () => {
                if (!enlace) return;
                await navigator.clipboard.writeText(enlace);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2500);
              }}
            >
              {copiado ? "Enlace copiado" : "Copiar enlace"}
            </button>
          </>
        ) : (
          <form action={publicar}>
            <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
            <button
              type="submit"
              className="btn btn--primary"
              disabled={publicando || estado !== "en_revision"}
              title={estado !== "en_revision" ? "Primero corre el análisis y revisa los hallazgos" : pendientes ? `Faltan ${pendientes} hallazgos por revisar` : undefined}
            >
              {publicando ? "Publicando…" : "Publicar enlace"}
            </button>
          </form>
        )}
      </div>
      {resultado ? <p className={resultado.ok ? "aviso-ok" : "aviso-error"}>{resultado.mensaje}</p> : null}
      {estado === "publicado" || estado === "cerrado" ? (
        <form action={cambiarEstado} className="row" style={{ gap: 12 }}>
          <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
          {estado === "publicado" ? (
            <>
              <button className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer" }} name="estado" value="en_revision">
                Volver a revisión (el enlace deja de abrir)
              </button>
              <button className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer" }} name="estado" value="cerrado">
                Cerrar expediente
              </button>
            </>
          ) : token ? (
            <button className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer" }} name="estado" value="publicado">
              Reabrir el informe publicado
            </button>
          ) : null}
        </form>
      ) : null}
      {puedeEliminar ? <EliminarExpediente diagnosticoId={diagnosticoId} publicado={estado === "publicado"} /> : null}
    </div>
  );
}
