import { z } from "zod";
import { analizar } from "@/features/analisis/motor";
import { analizarSeo } from "@/features/seo/motor";
import { firmaValida } from "@/features/trabajos/firma";

// Aquí llega el consumidor de la cola make-one-trabajos (cloudflare/cola.mjs) y espera a que el trabajo termine.
// No pide sesión (src/proxy.ts la deja pasar): solo actúa con la firma HMAC del mensaje, que nadie de fuera tiene.
export const maxDuration = 300;

const Uuid = z.uuid();
const Pedido = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("analisis"), organizacionId: Uuid, diagnosticoId: Uuid, emitido: z.number() }),
  z.object({ tipo: z.literal("seo"), organizacionId: Uuid, auditoriaId: Uuid, emitido: z.number() }),
]);
// Un mensaje viejo (reintentos de horas) ya no se corre.
const VIGENCIA_MS = 60 * 60_000;

export async function POST(req: Request) {
  const cuerpo = await req.text();
  if (!(await firmaValida(cuerpo, req.headers.get("x-make-one-firma")))) return Response.json({ error: "Firma inválida" }, { status: 401 });
  let datos: unknown;
  try {
    datos = JSON.parse(cuerpo);
  } catch {
    return Response.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const leido = Pedido.safeParse(datos);
  if (!leido.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  const t = leido.data;
  if (Date.now() - t.emitido > VIGENCIA_MS) return Response.json({ error: "Trabajo vencido" }, { status: 410 });

  try {
    if (t.tipo === "analisis") await analizar(t.organizacionId, t.diagnosticoId);
    else await analizarSeo(t.organizacionId, t.auditoriaId);
    return Response.json({ ok: true });
  } catch (e) {
    // El análisis deja su error en la bitácora; la cola no lo reintenta (repetiría el gasto).
    console.error("Trabajo falló", t.tipo, e);
    return Response.json({ ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Error" });
  }
}
