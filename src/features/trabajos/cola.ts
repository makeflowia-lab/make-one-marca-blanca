import "server-only";
import { after } from "next/server";

// Trabajos largos en segundo plano: el análisis de un expediente y el análisis SEO.
export type Trabajo =
  | { tipo: "analisis"; organizacionId: string; diagnosticoId: string }
  | { tipo: "seo"; organizacionId: string; auditoriaId: string };

type Cola = { send(cuerpo: Trabajo & { emitido: number }): Promise<unknown> };

async function colaDeCloudflare(): Promise<Cola | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as { COLA_TRABAJOS?: Cola };
    return env.COLA_TRABAJOS ?? null;
  } catch {
    return null; // fuera de Cloudflare (Vercel, local)
  }
}

// En Cloudflare, after() es waitUntil y se corta unos 30 s después de responder; el trabajo va a la cola
// make-one-trabajos y lo corre su consumidor (cloudflare/cola.mjs) sin ese corte. En Vercel o en local no hay cola
// y sigue con after(), como antes. Si la cola falla, también after(): mejor un análisis que se pueda cortar que ninguno.
export async function enSegundoPlano(trabajo: Trabajo, correr: () => Promise<unknown>) {
  const cola = await colaDeCloudflare();
  if (cola) {
    try {
      await cola.send({ ...trabajo, emitido: Date.now() });
      return;
    } catch (e) {
      console.error("No se pudo mandar el trabajo a la cola; corre aquí:", e);
    }
  }
  after(async () => {
    try {
      await correr();
    } catch (e) {
      console.error("Trabajo en segundo plano falló", trabajo.tipo, e);
    }
  });
}
