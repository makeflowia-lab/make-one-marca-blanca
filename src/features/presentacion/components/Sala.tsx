"use client";

import { useEffect, useRef, useState } from "react";
import { MapaZona, type Camara, type Punto } from "@/features/mapa/components/MapaZona";

export type PasoSala = { k: string; p: string; s: string; camara?: Camara; enfoque?: string | null };

// Sala de presentación del prototipo: superficie oscura, escenario 16:9 con el mapa en vivo, tarjeta
// del paso, riel de pasos, anterior/siguiente y pantalla completa. Cada paso mueve la cámara.
export function Sala({
  folio,
  pasos,
  mensaje,
  puntos = [],
  radioM = 3000,
  llave = null,
  pausado = false,
}: {
  folio?: string;
  pasos: PasoSala[];
  mensaje: string;
  puntos?: Punto[];
  radioM?: number;
  llave?: string | null;
  pausado?: boolean;
}) {
  const [i, setI] = useState(0);
  const sala = useRef<HTMLDivElement>(null);
  const paso = pasos[i];
  const conMapa = Boolean(paso?.camara && puntos.some((p) => p.mio));
  const ir = (n: number) => setI(Math.max(0, Math.min(pasos.length - 1, n)));

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => Math.min(pasos.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [pasos.length]);

  return (
    <div className="room" ref={sala}>
      <div className="room__top">
        <span className="panel__title">Recorrido en vivo · pantalla completa</span>
        <span className="row" style={{ gap: 12 }}>
          {folio ? (
            <span className="mono" style={{ color: "var(--room-text-2)" }}>
              {folio}
            </span>
          ) : null}
          <button
            type="button"
            className="mono"
            style={{ background: "none", border: 0, color: "var(--room-text-2)", cursor: "pointer", textDecoration: "underline" }}
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : sala.current?.requestFullscreen())}
          >
            Pantalla completa
          </button>
        </span>
      </div>
      <div className="room__stage">
        {conMapa ? (
          <MapaZona puntos={puntos} radioM={radioM} estilo="oscuro" llave={llave} pausado={pausado} camara={paso.camara!} enfoque={paso.enfoque ?? null} interactivo={false} />
        ) : (
          <div className="room__vacio">{mensaje}</div>
        )}
        {paso ? (
          <div className="room__card" aria-live="polite">
            <span className="k">{paso.k}</span>
            <p>{paso.p}</p>
            <span className="src">{paso.s}</span>
          </div>
        ) : null}
      </div>
      <ol className="rail">
        {pasos.map((s, j) => (
          <li key={s.k}>
            <button type="button" aria-current={j === i ? "true" : "false"} onClick={() => ir(j)}>
              {s.k}
            </button>
          </li>
        ))}
      </ol>
      <div className="room__ctl">
        <button className="btn" type="button" onClick={() => ir(i - 1)} disabled={i === 0}>
          Anterior
        </button>
        <button className="btn btn--primary" type="button" onClick={() => ir(i + 1)} disabled={i >= pasos.length - 1}>
          Siguiente
        </button>
      </div>
    </div>
  );
}
