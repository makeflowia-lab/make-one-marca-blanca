// Firma de los trabajos de la cola (la misma que cloudflare/cola.mjs): HMAC-SHA256 con LLAVE_CIFRADO.
const PREFIJO = "make-one/trabajo/v1:";

export async function firmar(cuerpo: string, secreto: string): Promise<string> {
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(PREFIJO + secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", llave, new TextEncoder().encode(cuerpo));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function firmaValida(cuerpo: string, recibida: string | null): Promise<boolean> {
  const secreto = process.env.LLAVE_CIFRADO;
  if (!secreto || !recibida || !/^[0-9a-f]{64}$/.test(recibida)) return false;
  const esperada = await firmar(cuerpo, secreto);
  // Comparación de tiempo constante.
  let distinto = 0;
  for (let i = 0; i < esperada.length; i++) distinto |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i);
  return distinto === 0;
}
