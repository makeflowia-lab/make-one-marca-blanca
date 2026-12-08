import { informePublico } from "@/features/informe/publico";
import { pdfDelInforme } from "@/features/informe/pdf";
import { folio } from "@/features/diagnosticos/formato";
import { crearLimite } from "@/shared/lib/limite-memoria";

export const maxDuration = 60;

// Cada PDF es un trabajo de pago en Cloudflare Browser Run y esta ruta no pide sesión. Dos frenos:
// - Caché: el mismo informe se sirve 1 minuto sin volver a Browser Run (corta las ráfagas). En Vercel lo hace la
//   CDN (s-maxage); en Cloudflare Workers la CDN no guarda lo que responde el Worker, así que se usa la Cache API
//   (1-nov-2026). Se revisa antes que el informe siga publicado; si se despublica, el PDF ya no sale.
// - Límite por IP (memoria de la instancia): pasado el límite no hay error, se abre la hoja para
//   imprimir o guardar como PDF en el navegador, igual que cuando no hay llave de Cloudflare.
const CACHE_PDF = "public, max-age=0, s-maxage=60";
const pdfPorIp = crearLimite({ maximo: 5, ventanaMs: 10 * 60_000 });

// En Cloudflare la IP real llega en cf-connecting-ip (x-real-ip es de Vercel).
function ipDe(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "sin-ip"
  );
}

// Cache API de Cloudflare (no existe en Vercel ni en local: ahí no se usa).
function cacheDeCloudflare(): Cache | null {
  const c = (globalThis as { caches?: { default?: Cache } }).caches;
  return c?.default ?? null;
}

// "Descargar PDF": con la llave de Cloudflare se genera en el servidor desde la hoja de impresión
// del propio informe; sin ella, se abre el informe listo para "Guardar como PDF" en el navegador.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await informePublico(token);
  if (!e) return new Response("No encontrado", { status: 404 });
  const cache = cacheDeCloudflare();
  const llave = new Request(new URL(`/informe/${encodeURIComponent(token)}/pdf`, req.url).toString());
  const guardado = cache ? await cache.match(llave).catch(() => undefined) : undefined;
  if (guardado) return guardado;
  const r = pdfPorIp(ipDe(req)) ? await pdfDelInforme(token, e.d.organizationId) : null;
  if (r?.pdf) {
    const cabeceras = {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="diagnostico-${folio(e.d.folio).toLowerCase()}.pdf"`,
    };
    const bytes = new Uint8Array(r.pdf);
    if (cache) await cache.put(llave, new Response(bytes, { headers: { ...cabeceras, "Cache-Control": "public, max-age=60" } })).catch(() => {});
    return new Response(bytes, { headers: { ...cabeceras, "Cache-Control": CACHE_PDF } });
  }
  // Dirección relativa: el navegador vuelve al mismo sitio sin que el servidor lea el Host.
  return new Response(null, { status: 302, headers: { Location: `/informe/${token}?imprimir=1`, "Cache-Control": "no-store" } });
}
