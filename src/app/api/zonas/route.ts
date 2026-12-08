import { z } from "zod";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { cargarZona } from "@/features/zonas/cargar";

// Carga los negocios de la zona visible en el mapa desde Overture Maps (cualquier país).
export const maxDuration = 300;

const Caja = z.object({
  minLat: z.number().min(-90).max(90),
  minLng: z.number().min(-180).max(180),
  maxLat: z.number().min(-90).max(90),
  maxLng: z.number().min(-180).max(180),
  nombre: z.string().trim().min(2).max(120),
});

export async function POST(req: Request) {
  const sesion = await obtenerSesion();
  if (!sesion) return Response.json({ error: "Sin acceso" }, { status: 403 });
  const leido = Caja.safeParse(await req.json().catch(() => null));
  if (!leido.success) return Response.json({ error: "Zona inválida" }, { status: 400 });
  try {
    const { nombre, ...caja } = leido.data;
    const r = await cargarZona(caja, nombre);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "No se pudo cargar la zona." }, { status: 500 });
  }
}
