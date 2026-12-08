"use client";

import Link from "next/link";
import { useState } from "react";
import { MARCA } from "@/config/marca";

// Descargas del informe publicado. "Enviar PDF por correo" abre el correo ya armado (destinatario,
// asunto, mensaje y el PDF adjunto) para mandarlo desde la cuenta de envío de Configuración.
export function DescargasInforme({
  diagnosticoId,
  token,
  archivo,
  negocio,
  correo,
  hayPdf,
}: {
  diagnosticoId: string;
  token: string;
  archivo: string;
  negocio: string;
  // Cuenta de envío configurada: remitente y destinatario por defecto. null = sin configurar.
  correo: string | null;
  hayPdf: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [para, setPara] = useState(correo ?? "");
  const [asunto, setAsunto] = useState(`Diagnóstico de captación digital · ${negocio}`);
  const [mensaje, setMensaje] = useState(`Hola:\n\nLe comparto el diagnóstico de captación digital de ${negocio}. Va adjunto en PDF.\n\n${MARCA.empresa}`);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    setEnviando(true);
    setResultado(null);
    try {
      const res = await fetch(`/api/diagnosticos/${diagnosticoId}/enviar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ para, asunto, mensaje }),
      });
      const r = (await res.json().catch(() => ({}))) as { mensaje?: string; error?: string };
      setResultado(res.ok ? { ok: true, texto: r.mensaje ?? "Enviado." } : { ok: false, texto: r.error ?? "No se pudo enviar." });
    } catch {
      setResultado({ ok: false, texto: "No se pudo enviar. Revisa la conexión." });
    }
    setEnviando(false);
  }

  const falta = [!correo && "el correo de envío", !hayPdf && "la llave de Cloudflare (arma el PDF)"].filter(Boolean).join(" y ");

  return (
    <>
      <div className="row">
        <a className="btn" href={`/informe/${token}?imprimir=1`} target="_blank" rel="noreferrer">
          Imprimir o guardar como PDF
        </a>
        <button type="button" className="btn" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          Enviar PDF por correo
        </button>
        <a className="btn" href={`/informe/${token}/plan`}>
          Plan de acción en Excel
        </a>
      </div>
      {abierto && falta ? (
        <p className="muted">
          Para enviar por correo falta {falta}.{" "}
          <Link href="/configuracion" className="link">
            Configuración
          </Link>
        </p>
      ) : null}
      {abierto && !falta ? (
        <form onSubmit={enviar} style={{ display: "grid", gap: 12 }}>
          <div className="field">
            <label htmlFor="correo-para">Para</label>
            <input id="correo-para" className="input input--mono" value={para} onChange={(e) => setPara(e.target.value)} placeholder="cliente@correo.com" autoComplete="off" />
            <p className="muted">Sale de {correo}. Para varios destinatarios, sepáralos con coma.</p>
          </div>
          <div className="field">
            <label htmlFor="correo-asunto">Asunto</label>
            <input id="correo-asunto" className="input" value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={160} />
          </div>
          <div className="field">
            <label htmlFor="correo-mensaje">Mensaje</label>
            <textarea id="correo-mensaje" className="input" rows={6} style={{ padding: 10 }} value={mensaje} onChange={(e) => setMensaje(e.target.value)} maxLength={3000} />
            <p className="muted">
              Adjunto: <span className="mono">{archivo}</span>. El enlace del informe en línea se agrega al final del mensaje.
            </p>
          </div>
          <div className="row">
            <button className="btn btn--primary" disabled={enviando || !para.trim() || !asunto.trim()}>
              {enviando ? "Armando el PDF y enviando…" : "Enviar"}
            </button>
            <button type="button" className="btn" onClick={() => setAbierto(false)} disabled={enviando}>
              Cerrar
            </button>
            {resultado ? <span className={resultado.ok ? "muted" : "aviso-error"}>{resultado.texto}</span> : null}
          </div>
        </form>
      ) : null}
    </>
  );
}
