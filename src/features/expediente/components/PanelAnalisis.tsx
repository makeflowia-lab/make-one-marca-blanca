"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PasoAnalisis } from "@/db/schema";

const horaCorta = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "America/Mexico_City" }).format(new Date(iso));

// Panel "Análisis en curso" del prototipo con la bitácora real: cada paso con su hora. Mientras corre,
// la página se refresca sola cada 2.5 s.
export function PanelAnalisis({
  diagnosticoId,
  folio,
  log,
  iniciado,
  terminado,
  puedeCorrer,
  faltantes,
}: {
  diagnosticoId: string;
  folio: string;
  log: PasoAnalisis[];
  iniciado?: string;
  terminado?: string;
  puedeCorrer: boolean;
  faltantes: string[];
}) {
  const router = useRouter();
  const [lanzando, setLanzando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reciente = iniciado ? Date.now() - Date.parse(iniciado) < 6 * 60_000 : false;
  const corriendo = Boolean(iniciado && !terminado && reciente);
  const interrumpido = Boolean(iniciado && !terminado && !reciente);

  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(t);
  }, [corriendo, router]);

  async function correr() {
    setLanzando(true);
    setError(null);
    const res = await fetch(`/api/diagnosticos/${diagnosticoId}/analizar`, { method: "POST" });
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "No se pudo iniciar.");
    setLanzando(false);
    router.refresh();
  }

  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Análisis en curso</span>
        <span className="mono muted">{folio}</span>
      </div>
      <div className="panel__body">
        {log.length ? (
          <ol className="steps">
            {log.map((p, i) => (
              <li key={`${p.paso}-${i}`} className={p.estado === "hecho" ? "done" : p.estado === "en_curso" ? "now" : "wait"}>
                <i />
                <span>
                  {p.paso}
                  {p.detalle ? <span className="muted"> · {p.detalle}</span> : null}
                </span>
                <span className="t" style={p.estado === "error" ? { color: "#9d4a3f" } : undefined}>
                  {p.estado === "en_curso" ? "en curso" : p.estado === "omitido" ? "omitido" : p.estado === "error" ? "error" : horaCorta(p.hora)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">Todavía no se analiza este negocio.</p>
        )}
        {interrumpido ? <p className="aviso-error">El análisis anterior se interrumpió. Vuelve a correrlo.</p> : null}
        {faltantes.length ? (
          <p className="muted">
            Opcional, sin llave no se hace: {faltantes.length > 1 ? `${faltantes.slice(0, -1).join(", ")} ni ${faltantes.at(-1)}` : faltantes[0]}. Lo demás se analiza igual.{" "}
            <Link href="/configuracion" className="link">
              Configuración
            </Link>
          </p>
        ) : null}
        {puedeCorrer ? (
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={correr} disabled={lanzando || corriendo}>
              {corriendo ? "Analizando…" : log.length ? "Volver a analizar" : "Correr el análisis"}
            </button>
            {log.length && !corriendo ? <span className="muted">Volver a analizar reinicia la revisión de hallazgos.</span> : null}
          </div>
        ) : null}
        {error ? <p className="aviso-error">{error}</p> : null}
        <p className="muted">Pasos reales con su hora. Si uno falla, se reintenta sin repetir los anteriores.</p>
      </div>
    </div>
  );
}
