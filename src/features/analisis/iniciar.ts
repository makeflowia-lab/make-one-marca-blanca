import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { enSegundoPlano } from "@/features/trabajos/cola";
import { analizar } from "./motor";

// Arranca el análisis en segundo plano (en Cloudflare por la cola make-one-trabajos; en Vercel o local con after):
// la pantalla consulta la bitácora mientras avanza.
// Reinicia la bitácora; el motor reemplaza el grupo automático y los hallazgos.
export async function iniciarAnalisis(organizacionId: string, diagnosticoId: string) {
  await db
    .update(schema.diagnoses)
    .set({ analysis: { log: [], iniciado: new Date().toISOString() } })
    .where(eq(schema.diagnoses.id, diagnosticoId));
  await enSegundoPlano({ tipo: "analisis", organizacionId, diagnosticoId }, () => analizar(organizacionId, diagnosticoId));
}

export const analisisEnCurso = (a: { iniciado?: string; terminado?: string }) =>
  Boolean(a.iniciado && !a.terminado && Date.now() - Date.parse(a.iniciado) < 6 * 60_000);
