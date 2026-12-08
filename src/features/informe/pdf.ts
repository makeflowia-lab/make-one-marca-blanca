import "server-only";
import { leerCredencial } from "@/features/proveedores/servicio";
import { pdfDeUrl } from "@/features/analisis/complementos";
import { MARCA } from "@/config/marca";

export type PdfInforme = { pdf: Buffer } | { pdf: null; motivo: "sin_llave" | "local" | "fallo" };

// Dirección pública de la app, fija (src/config/marca.ts → urlApp). Cloudflare abre el informe aquí con la cuenta del dueño y el
// enlace del correo apunta aquí: nunca se arma con el Host o X-Forwarded-Host de la petición, que
// quien pide podría cambiar. En `next dev` es localhost (Cloudflare no lo alcanza: ahí no hay PDF).
const ORIGEN_PUBLICO = MARCA.urlApp;
const ORIGEN_LOCAL = "http://localhost:3000";
export function origenPublico(): string {
  return process.env.NODE_ENV === "development" ? ORIGEN_LOCAL : ORIGEN_PUBLICO;
}

// PDF del informe publicado, generado en el servidor (Cloudflare Browser Run) desde su hoja de
// impresión. Cloudflare abre la dirección pública, así que en local no se puede.
export async function pdfDelInforme(token: string, organizacionId: string): Promise<PdfInforme> {
  const cf = await leerCredencial(organizacionId, "cloudflare_browser_run");
  if (!cf) return { pdf: null, motivo: "sin_llave" };
  const origen = origenPublico();
  if (origen === ORIGEN_LOCAL) return { pdf: null, motivo: "local" };
  const pdf = await pdfDeUrl({ accountId: cf.accountId, apiToken: cf.apiToken }, `${origen}/informe/${token}?pdf=1`, organizacionId).catch(() => null);
  return pdf ? { pdf } : { pdf: null, motivo: "fallo" };
}
