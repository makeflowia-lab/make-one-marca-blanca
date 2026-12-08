import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { libro, respuestaExcel } from "@/features/descargas/excel";
import type { ResultadoSeo } from "@/features/seo/motor";
import { MARCA } from "@/config/marca";

// Plan SEO en Excel: lo que falta o se puede mejorar, por prioridad, con acción, quién y esfuerzo.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion();
  if (!sesion) return new Response("Sin acceso", { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("No encontrado", { status: 404 });
  const [a] = await db
    .select()
    .from(schema.seoAudits)
    .where(and(eq(schema.seoAudits.id, id), eq(schema.seoAudits.organizationId, sesion.organizacionId)))
    .limit(1);
  if (!a || a.status !== "listo") return new Response("No encontrado", { status: 404 });
  const r = a.result as unknown as ResultadoSeo;
  const peso = { alta: 0, media: 1, baja: 2 } as const;
  const filas = r.revisiones
    .filter((x) => x.estado === "falta" || x.estado === "mejorar")
    .sort((x, y) => peso[x.prioridad] - peso[y.prioridad] || (x.estado === "falta" ? -1 : 1))
    .map((x) => [x.prioridad, x.categoria, x.nombre, x.estado === "falta" ? "Falta" : "Mejorar", x.accion, x.quien, x.esfuerzo, x.evidencia, "Pendiente"]);
  const dominio = a.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const xlsx = await libro(
    "Plan SEO",
    [
      { titulo: "Prioridad", ancho: 10 },
      { titulo: "Categoría", ancho: 24 },
      { titulo: "Revisión", ancho: 34 },
      { titulo: "Estado", ancho: 10 },
      { titulo: "Acción", ancho: 60 },
      { titulo: "Quién", ancho: 26 },
      { titulo: "Esfuerzo", ancho: 10 },
      { titulo: "Evidencia", ancho: 70 },
      { titulo: "Seguimiento", ancho: 13 },
    ],
    filas,
    `${dominio} · plan SEO · ${MARCA.empresa}${a.keyword ? ` · búsqueda «${a.keyword}»` : ""}`,
  );
  return respuestaExcel(xlsx, `plan-seo-${dominio.replace(/[^a-z0-9.-]/gi, "-")}.xlsx`);
}
