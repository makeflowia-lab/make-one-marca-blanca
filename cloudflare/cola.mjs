// Consumidor de la cola make-one-trabajos (1-nov-2026).
//
// En Cloudflare Workers, after() de Next es waitUntil: el trabajo vive unos 30 s después de responder, y un análisis
// (sitios, PageSpeed, modelo, navegador) tarda minutos. Por eso en Cloudflare el análisis y el análisis SEO van a esta
// cola; su consumidor puede durar hasta 15 minutos y le pide el trabajo a la propia app (/api/interno/trabajo) por el
// enlace WORKER_SELF_REFERENCE, esperando la respuesta: esa petición no tiene el corte de los 30 s.
//
// El mensaje va firmado (HMAC-SHA256 con LLAVE_CIFRADO, la llave que ya tiene el Worker): la ruta es alcanzable desde
// fuera y sin la firma no hace nada. La misma firma está en src/features/trabajos/firma.ts (la prueba compara ambas).

// La dirección pública de la app va en wrangler.jsonc → "vars" → "URL_APP" (la misma de src/config/marca.ts).
export const destino = (env) => `${String(env?.URL_APP ?? "").replace(/\/$/, "")}/api/interno/trabajo`;
const PREFIJO = "make-one/trabajo/v1:";

export async function firmar(cuerpo, secreto) {
  if (!secreto) throw new Error("Falta LLAVE_CIFRADO");
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(PREFIJO + secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", llave, new TextEncoder().encode(cuerpo));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Un mensaje a la vez (max_batch_size 1 en wrangler.jsonc). Si la app respondió, se da por hecho aunque el trabajo
// haya fallado (el análisis deja su error en la bitácora): reintentar solo repetiría el gasto. Se reintenta una vez
// si no hubo respuesta.
export async function procesarLote(lote, env) {
  for (const m of lote.messages) {
    const cuerpo = JSON.stringify(m.body);
    try {
      const r = await env.WORKER_SELF_REFERENCE.fetch(destino(env), {
        method: "POST",
        headers: { "content-type": "application/json", "x-make-one-firma": await firmar(cuerpo, env.LLAVE_CIFRADO) },
        body: cuerpo,
      });
      const texto = await r.text();
      if (!r.ok) console.error("Trabajo de la cola", m.body?.tipo, r.status, texto.slice(0, 300));
      m.ack();
    } catch (e) {
      console.error("Trabajo de la cola sin respuesta; se reintenta:", e);
      m.retry();
    }
  }
}
