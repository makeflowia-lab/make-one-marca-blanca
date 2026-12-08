import "server-only";
import { cargarExpediente } from "@/features/diagnosticos/expediente";

// El informe público solo abre con su enlace (token) y mientras esté publicado.
export async function informePublico(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const e = await cargarExpediente({ token });
  if (!e || e.d.status !== "publicado") return null;
  return e;
}
