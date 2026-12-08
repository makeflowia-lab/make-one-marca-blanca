import { obtenerSesion } from "@/features/cuenta/sesion";
import { hojasDe, SECCIONES, type Seccion } from "@/features/descargas/datos";
import { libroVarias, respuestaExcel } from "@/features/descargas/excel";

// GET /api/descargas?seccion=expedientes|notas|hallazgos|competencia|seo|costos|equipo|todo
// Excel (.xlsx) armado en el servidor con la organización de la sesión (nunca con un dato del navegador).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sesion = await obtenerSesion();
  if (!sesion) return new Response("Sin acceso", { status: 403 });
  const seccion = (new URL(req.url).searchParams.get("seccion") ?? "todo") as Seccion;
  if (seccion !== "todo" && !(seccion in SECCIONES)) return new Response("Sección desconocida", { status: 400 });
  try {
    const hojas = await hojasDe(sesion.organizacionId, seccion);
    const xlsx = await libroVarias(hojas);
    const hoy = new Date().toISOString().slice(0, 10);
    return respuestaExcel(xlsx, `make-one-${seccion}-${hoy}.xlsx`);
  } catch (e) {
    console.error("[descargas] No se pudo armar el Excel:", e instanceof Error ? e.message : e);
    return new Response("No se pudo armar el Excel. Intenta de nuevo.", { status: 500 });
  }
}
