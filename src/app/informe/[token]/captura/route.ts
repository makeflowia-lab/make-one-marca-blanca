import { capturaDe } from "@/features/diagnosticos/expediente";
import { informePublico } from "@/features/informe/publico";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await informePublico(token);
  const c = e ? await capturaDe(e.d.id) : null;
  if (!c?.data) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(c.data), { headers: { "Content-Type": c.contentType ?? "image/jpeg", "Cache-Control": "public, max-age=600" } });
}
