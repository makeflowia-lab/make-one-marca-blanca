import { z } from "zod";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { estadoPresupuestoMapa, registrarTiles } from "@/features/mapa/presupuesto";

// El mapa manda aquí, por lotes, cuántos tiles de CARTO pidió. Responde el estado del freno para
// que el mapa se detenga si ya se llegó al presupuesto del mes.
const Lote = z.object({ tiles: z.number().int().min(1).max(5_000) });

export async function POST(req: Request) {
  const sesion = await obtenerSesion();
  if (!sesion) return Response.json({ error: "Sin acceso" }, { status: 403 });
  // sendBeacon manda texto plano: se lee como texto y se interpreta como JSON.
  const leido = Lote.safeParse(await req.text().then((t) => JSON.parse(t)).catch(() => null));
  if (!leido.success) return Response.json({ error: "Lote inválido" }, { status: 400 });
  await registrarTiles(sesion.organizacionId, leido.data.tiles);
  return Response.json(await estadoPresupuestoMapa(sesion.organizacionId));
}
