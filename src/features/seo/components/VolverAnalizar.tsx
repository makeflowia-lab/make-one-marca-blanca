"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function VolverAnalizar({ url, diagnosticoId, palabraClave }: { url: string; diagnosticoId: string | null; palabraClave: string | null }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      disabled={enviando}
      onClick={async () => {
        setEnviando(true);
        const res = await fetch("/api/seo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, diagnosticoId: diagnosticoId ?? undefined, palabraClave: palabraClave ?? undefined }),
        });
        const r = (await res.json().catch(() => ({}))) as { id?: string };
        setEnviando(false);
        if (r.id) router.push(`/seo/${r.id}`);
      }}
    >
      {enviando ? "Iniciando…" : "Volver a analizar"}
    </button>
  );
}
