"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MARCA } from "@/config/marca";

type Opcion = { id: string; etiqueta: string; sitio: string | null; palabra: string };

// Lanza un análisis SEO: de una página suelta o de la página de un expediente (para compararla con su grupo).
export function FormularioSeo({ expedientes, inicial }: { expedientes: Opcion[]; inicial?: string }) {
  const router = useRouter();
  const [exp, setExp] = useState(inicial ?? "");
  const elegido = expedientes.find((e) => e.id === exp);
  const [url, setUrl] = useState(elegido?.sitio ?? "");
  const [palabra, setPalabra] = useState(elegido?.palabra ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function elegir(id: string) {
    setExp(id);
    const e = expedientes.find((x) => x.id === id);
    if (e) {
      setUrl(e.sitio ?? "");
      setPalabra(e.palabra);
    }
  }

  async function analizar(ev: React.FormEvent) {
    ev.preventDefault();
    setEnviando(true);
    setError(null);
    const res = await fetch("/api/seo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url || undefined, diagnosticoId: exp || undefined, palabraClave: palabra || undefined }),
    });
    const r = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    setEnviando(false);
    if (!res.ok || !r.id) return setError(r.error ?? "No se pudo iniciar el análisis.");
    router.push(`/seo/${r.id}`);
  }

  return (
    <form onSubmit={analizar} className="panel">
      <div className="panel__head">
        <span className="panel__title">Analizar una página</span>
      </div>
      <div className="panel__body">
        <div className="field">
          <label htmlFor="seo-exp">Desde un expediente (opcional)</label>
          <select id="seo-exp" className="input" value={exp} onChange={(e) => elegir(e.target.value)}>
            <option value="">Ninguno: solo la página</option>
            {expedientes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.etiqueta}
              </option>
            ))}
          </select>
          <p className="muted">Con un expediente, la página se compara con la de los negocios de su grupo.</p>
        </div>
        <div className="field">
          <label htmlFor="seo-url">Página web</label>
          <input id="seo-url" className="input input--mono" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="negocio.com" />
        </div>
        <div className="field">
          <label htmlFor="seo-pk">Búsqueda que le interesa ganar</label>
          <input id="seo-pk" className="input" value={palabra} onChange={(e) => setPalabra(e.target.value)} placeholder={MARCA.ejemploBusqueda} />
        </div>
        <div className="row">
          <button className="btn btn--primary" disabled={enviando || (!url && !exp)}>
            {enviando ? "Iniciando…" : "Analizar"}
          </button>
          {error ? <span className="aviso-error">{error}</span> : null}
        </div>
      </div>
    </form>
  );
}
