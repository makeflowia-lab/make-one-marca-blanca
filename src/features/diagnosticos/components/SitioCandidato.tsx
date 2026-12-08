"use client";

import { useEffect, useState } from "react";
import { comprobarSitioWeb } from "@/features/datos-abiertos/busqueda";

type Estado = { tipo: "sin" } | { tipo: "comprobando" } | { tipo: "abre" } | { tipo: "no_abre"; motivo: string };
type Modo = "registrado" | "ninguno" | "otro";

const dominio = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const opcion = { minHeight: 26, fontSize: 12.5, padding: "0 8px" } as const;

// Línea "Sitio web" de "¿Es este negocio?": el sitio que registra la fuente se prueba en vivo. Si no
// abre, se dice "No tiene página web" y la registrada queda como opción (no se muestra como su página).
export function SitioCandidato({ registrado }: { registrado: string | null }) {
  const [estado, setEstado] = useState<Estado>(registrado ? { tipo: "comprobando" } : { tipo: "sin" });
  const [modo, setModo] = useState<Modo>(registrado ? "registrado" : "ninguno");
  const [otro, setOtro] = useState("");

  useEffect(() => {
    let vigente = true;
    setOtro("");
    if (!registrado) {
      setEstado({ tipo: "sin" });
      setModo("ninguno");
      return;
    }
    setEstado({ tipo: "comprobando" });
    setModo("registrado");
    comprobarSitioWeb(registrado).then((r) => {
      if (!vigente) return;
      if (r.abre) setEstado({ tipo: "abre" });
      else {
        setEstado({ tipo: "no_abre", motivo: r.motivo ?? "No respondió." });
        setModo("ninguno");
      }
    });
    return () => {
      vigente = false;
    };
  }, [registrado]);

  const chip = (m: Modo, texto: string) => (
    <button type="button" className={`chip${modo === m ? " chip--solid" : ""}`} style={opcion} onClick={() => setModo(m)} aria-pressed={modo === m}>
      {texto}
    </button>
  );

  return (
    <dd style={{ display: "grid", gap: 6 }}>
      <input type="hidden" name="sitioModo" value={modo} />
      <input type="hidden" name="sitioWeb" value={modo === "otro" ? otro : ""} />

      {estado.tipo === "comprobando" ? <span className="mono">{dominio(registrado!)} · comprobando si abre…</span> : null}

      {estado.tipo === "abre" ? (
        <span>
          {modo === "registrado" ? (
            <>
              <span className="mono">{dominio(registrado!)}</span> <span className="aviso-ok">· abre</span>
            </>
          ) : modo === "ninguno" ? (
            "No tiene página web"
          ) : null}
        </span>
      ) : null}

      {estado.tipo === "no_abre" ? (
        <>
          {modo === "ninguno" ? <b style={{ fontWeight: 500 }}>No tiene página web</b> : null}
          <span className="muted">
            La registrada ({dominio(registrado!)}) no abre: {estado.motivo.replace(/\.$/, "").toLowerCase()}.
          </span>
        </>
      ) : null}

      {estado.tipo === "sin" && modo === "ninguno" ? <span>No tiene página web registrada</span> : null}

      {estado.tipo !== "comprobando" ? (
        <span className="row" style={{ gap: 6 }}>
          {estado.tipo === "sin" ? chip("ninguno", "No tiene") : chip("ninguno", "No tiene")}
          {registrado ? chip("registrado", `Usar ${dominio(registrado)}`) : null}
          {chip("otro", estado.tipo === "sin" ? "Agregar la suya" : "Otra dirección")}
        </span>
      ) : null}

      {modo === "otro" ? (
        <input className="input input--mono" value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="negocio.com" style={{ minHeight: 34 }} autoFocus />
      ) : null}
      {modo === "ninguno" && estado.tipo === "no_abre" ? (
        <span className="muted" style={{ fontSize: 12.5 }}>
          El diagnóstico lo reportará: su página registrada ya no funciona.
        </span>
      ) : null}
    </dd>
  );
}
