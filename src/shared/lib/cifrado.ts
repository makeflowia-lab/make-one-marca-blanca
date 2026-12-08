import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM con la llave maestra LLAVE_CIFRADO (32 bytes en base64, solo en .env.local / Vercel).
// "contexto" se autentica junto al texto (AAD): una llave cifrada para un proveedor u organización
// no se puede copiar a otra fila y descifrarse ahí.
const VERSION = "v1";

function llaveMaestra(): Buffer {
  const b64 = process.env.LLAVE_CIFRADO;
  if (!b64) throw new Error("Falta LLAVE_CIFRADO en .env.local (npm run llave:nueva).");
  const llave = Buffer.from(b64, "base64");
  if (llave.length !== 32) throw new Error("LLAVE_CIFRADO debe ser de 32 bytes en base64.");
  return llave;
}

export function cifrar(textoPlano: string, contexto: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", llaveMaestra(), iv);
  cipher.setAAD(Buffer.from(contexto, "utf8"));
  const cifrado = Buffer.concat([cipher.update(textoPlano, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${Buffer.concat([iv, tag, cifrado]).toString("base64")}`;
}

export function descifrar(paquete: string, contexto: string): string {
  const [version, cuerpo] = paquete.split(":");
  if (version !== VERSION || !cuerpo) throw new Error("Formato de secreto desconocido.");
  const datos = Buffer.from(cuerpo, "base64");
  const decipher = createDecipheriv("aes-256-gcm", llaveMaestra(), datos.subarray(0, 12));
  decipher.setAAD(Buffer.from(contexto, "utf8"));
  decipher.setAuthTag(datos.subarray(12, 28));
  return Buffer.concat([decipher.update(datos.subarray(28)), decipher.final()]).toString("utf8");
}
