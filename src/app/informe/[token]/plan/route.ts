import { informePublico } from "@/features/informe/publico";
import { planDe } from "@/features/diagnosticos/expediente";
import { folio } from "@/features/diagnosticos/formato";
import { libro, respuestaExcel } from "@/features/descargas/excel";
import { MARCA } from "@/config/marca";

// Excel del plan de acción: acción, quién, esfuerzo, plazo y estado, para dar seguimiento con el dueño.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await informePublico(token);
  if (!e) return new Response("No encontrado", { status: 404 });
  const plan = planDe(e.oportunidades.filter((h) => h.status === "aprobado"));
  const filas = Object.entries(plan).flatMap(([plazo, pasos]) => pasos.map((p) => [p.op, p.accion, p.quien, p.esfuerzo, plazo, "Pendiente"]));
  const xlsx = await libro(
    "Plan de acción",
    [
      { titulo: "Folio", ancho: 8 },
      { titulo: "Acción", ancho: 60 },
      { titulo: "Quién", ancho: 28 },
      { titulo: "Esfuerzo", ancho: 11 },
      { titulo: "Plazo", ancho: 14 },
      { titulo: "Estado", ancho: 12 },
    ],
    filas,
    `${e.n.name} · ${folio(e.d.folio)} · ${MARCA.empresa} · plan de acción del diagnóstico de captación digital`,
  );
  return respuestaExcel(xlsx, `plan-de-accion-${folio(e.d.folio).toLowerCase()}.xlsx`);
}
