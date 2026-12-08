// Entrada del Worker make-one (wrangler.jsonc → main): lo de siempre de OpenNext (fetch) y el consumidor de la cola
// make-one-trabajos (queue), que corre el análisis y el análisis SEO sin el corte de 30 s de waitUntil (cloudflare/cola.mjs).
import openNext from "../.open-next/worker.js";
import { procesarLote } from "./cola.mjs";

export * from "../.open-next/worker.js";

export default {
  fetch: (req, env, ctx) => openNext.fetch(req, env, ctx),
  queue: (lote, env) => procesarLote(lote, env),
};
