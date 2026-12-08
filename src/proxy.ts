import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import type { NextRequest } from "next/server";

// Todo Make One requiere sesión, salvo la entrada, el informe que se comparte por enlace (abre
// solo con su token y mientras esté publicado) y el aviso de privacidad y los términos (kit legal,
// 27-oct-2026), que deben leerse sin entrar.
// /api/interno/trabajo la llama la cola de Cloudflare (sin sesión): la ruta solo actúa con la firma HMAC del mensaje.
const esPublica = createRouteMatcher(["/entrar(.*)", "/informe/(.*)", "/aviso-de-privacidad", "/terminos-y-condiciones", "/api/interno/trabajo"]);

// Las rutas /api que cambian datos se apoyan en la cookie de sesión de Clerk. Una página de otro
// sitio puede mandarles un POST "simple" (text/plain, sin preflight) y el navegador le agrega esa
// cookie; el mismo navegador dice de dónde viene la petición (Sec-Fetch-Site y Origin), así que se
// rechaza lo que no salga de Make One mismo. Si una petición no trae esos encabezados (no es de un
// navegador), sigue igual y la ruta pide sesión como siempre.
//
// Hoy todas las rutas de src/app/api las llama el propio Make One desde el navegador (fetch y
// sendBeacon del mismo origen): seo, zonas, mapa/uso, diagnosticos/[id]/analizar y
// diagnosticos/[id]/enviar. La única que llega de servidor a servidor es interno/trabajo (la cola, por el
// enlace WORKER_SELF_REFERENCE, sin Origin ni Sec-Fetch-Site: no la frena esta revisión). Si algún día
// se agrega uno, va en EXENTAS con su razón (y con su propia verificación, p. ej. firma).
const CAMBIAN_DATOS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const EXENTAS: RegExp[] = [];

function vieneDeOtroOrigen(req: NextRequest): boolean {
  // Si el navegador manda Sec-Fetch-Site, manda él: no se comparan hosts (un host interno distinto en
  // Vercel no puede bloquear a Make One). Origin solo para navegadores sin esa cabecera.
  const sitio = req.headers.get("sec-fetch-site");
  if (sitio) return sitio !== "same-origin";
  const origen = req.headers.get("origin");
  if (!origen) return false;
  let host: string;
  try {
    host = new URL(origen).host;
  } catch {
    return true; // "Origin: null" (iframe aislado, redirecciones raras): no es Make One
  }
  const propios = [req.nextUrl.host, req.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), req.headers.get("host")];
  return !propios.includes(host);
}

export default clerkMiddleware(async (auth, req) => {
  const ruta = req.nextUrl.pathname;
  if (ruta.startsWith("/api/") && CAMBIAN_DATOS.has(req.method) && !EXENTAS.some((re) => re.test(ruta)) && vieneDeOtroOrigen(req)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }
  if (!esPublica(req)) await auth.protect();
});

export const config = {
  matcher: [
    // Todo menos los internos de Next y los archivos estáticos.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|mjs|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/:path*",
  ],
};
