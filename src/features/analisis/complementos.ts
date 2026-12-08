import "server-only";
import { registrarUso, diaUtc } from "@/features/costos/uso";
import { MARCA } from "@/config/marca";

// Complementos opcionales del análisis. Cada uno corre solo si su llave está en Configuración; si
// falta o falla, el paso queda "omitido" y el informe lo dice en "Qué no pudimos ver".

const VIEWPORT = { width: 390, height: 844 };
// El render se presenta como un celular (y dice quién es): con el agente por defecto del navegador sin
// pantalla hay servidores que contestan 403 y se analizaría la página de error en vez del sitio.
const AGENTE_MOVIL = `Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 MakeOneBot/0.1 (+${MARCA.sitioWeb})`;
const SELECTORES_CONTACTO = [
  'a[href^="tel:"]',
  'a[href*="wa.me"]',
  'a[href*="whatsapp"]',
  'a[href*="doctoralia"]',
  'a[href*="agendapro"]',
  'a[href*="calendly"]',
];

type Cloudflare = { accountId: string; apiToken: string };

async function browserRun(cf: Cloudflare, endpoint: string, cuerpo: unknown, organizacionId: string) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/browser-rendering/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cf.apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(60_000),
  });
  const ms = Number(res.headers.get("x-browser-ms-used") ?? 0);
  if (ms > 0) await registrarUso(organizacionId, "cloudflare_browser_run", "segundos", 0, Math.ceil(ms / 1000), diaUtc());
  return res;
}

// ¿Se ve un botón de WhatsApp, llamada o reserva en la primera pantalla del celular (390×844)?
export async function contactoEnPrimeraPantalla(cf: Cloudflare, url: string, organizacionId: string) {
  const res = await browserRun(
    cf,
    "scrape",
    { url, viewport: VIEWPORT, userAgent: AGENTE_MOVIL, gotoOptions: { waitUntil: "networkidle2", timeout: 30_000 }, elements: SELECTORES_CONTACTO.map((selector) => ({ selector })) },
    organizacionId,
  );
  if (!res.ok) throw new Error(`Browser Run respondió ${res.status}`);
  const datos = (await res.json()) as {
    result?: { selector: string; results: { top: number; left: number; width: number; height: number; text: string }[] }[];
    meta?: { status?: number };
  };
  // Si el sitio le negó la página al navegador (403, 5xx…), no hay nada que medir: no es "sin botones".
  if (typeof datos.meta?.status === "number" && datos.meta.status >= 400) throw new Error(`El sitio respondió ${datos.meta.status} al navegador`);
  const elementos = (datos.result ?? []).flatMap((r) => r.results.map((e) => ({ ...e, selector: r.selector })));
  const visibles = elementos.filter((e) => e.width > 0 && e.height > 0 && e.top >= 0 && e.top < VIEWPORT.height);
  const primero = elementos.filter((e) => e.width > 0 && e.height > 0).sort((a, b) => a.top - b.top)[0];
  return { visible: visibles.length > 0, primeroPx: primero ? Math.round(primero.top) : null, total: elementos.length };
}

export async function capturaMovil(cf: Cloudflare, url: string, organizacionId: string): Promise<Buffer | null> {
  const res = await browserRun(
    cf,
    "screenshot",
    { url, viewport: VIEWPORT, userAgent: AGENTE_MOVIL, gotoOptions: { waitUntil: "networkidle2", timeout: 30_000 }, screenshotOptions: { type: "jpeg", quality: 70 } },
    organizacionId,
  );
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("image")) return null;
  return Buffer.from(await res.arrayBuffer());
}

export async function pdfDeUrl(cf: Cloudflare, url: string, organizacionId: string): Promise<Buffer | null> {
  const res = await browserRun(cf, "pdf", { url, gotoOptions: { waitUntil: "networkidle0", timeout: 45_000 }, pdfOptions: { format: "a4", printBackground: true } }, organizacionId);
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("pdf")) return null;
  return Buffer.from(await res.arrayBuffer());
}

// Carga del contenido principal en celular simulado (PageSpeed Insights). Devuelve milisegundos.
export async function cargaMovil(apiKey: string, url: string, organizacionId: string): Promise<number | null> {
  const q = new URLSearchParams({ url, strategy: "mobile", category: "performance", key: apiKey });
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(90_000) });
  await registrarUso(organizacionId, "google_pagespeed", "runPagespeed", 0);
  if (!res.ok) return null;
  const datos = (await res.json()) as { lighthouseResult?: { audits?: Record<string, { numericValue?: number }> } };
  const lcp = datos.lighthouseResult?.audits?.["largest-contentful-paint"]?.numericValue;
  return typeof lcp === "number" ? Math.round(lcp) : null;
}

// Modelo de lenguaje: lista tratamientos y precios del texto del sitio. Cada dato trae el fragmento
// literal que lo prueba; lo que no aparezca tal cual en el texto se descarta (validador).
export async function extraerConModelo(
  llm: { pasarela?: string; apiKey: string; modelo?: string },
  texto: string,
  organizacionId: string,
): Promise<{ tratamientos: { nombre: string; fragmento: string }[]; precios: { tipo: string; fragmento: string }[] } | null> {
  const url = llm.pasarela === "vercel" ? "https://ai-gateway.vercel.sh/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
  const modelo = llm.modelo || "openai/gpt-4.1-mini";
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${llm.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelo,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'Lees el texto de la página web de un negocio local. En "tratamientos" van sus servicios, tratamientos o productos. Responde solo JSON: {"tratamientos":[{"nombre":"","fragmento":""}],"precios":[{"tipo":"Precios|Financiamiento|Precio de valoración","fragmento":""}]}. "fragmento" debe ser una cita literal y corta del texto. No inventes nada que no esté en el texto.',
        },
        { role: "user", content: texto.slice(0, 12_000) },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) return null;
  const datos = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const entrada = datos.usage?.prompt_tokens ?? 0;
  const salida = datos.usage?.completion_tokens ?? 0;
  // Precio de referencia de gpt-4.1-mini (USD por millón): 0.40 entrada, 1.60 salida.
  await registrarUso(organizacionId, "modelo_lenguaje", modelo, (entrada * 0.4 + salida * 1.6) / 1_000_000);
  try {
    const crudo = JSON.parse(datos.choices?.[0]?.message?.content ?? "{}") as {
      tratamientos?: { nombre?: string; fragmento?: string }[];
      precios?: { tipo?: string; fragmento?: string }[];
    };
    const plano = texto.toLowerCase().replace(/\s+/g, " ");
    const citado = (f?: string) => Boolean(f && f.length >= 3 && plano.includes(f.toLowerCase().replace(/\s+/g, " ")));
    return {
      tratamientos: (crudo.tratamientos ?? []).filter((t) => t.nombre && citado(t.fragmento)).map((t) => ({ nombre: t.nombre!, fragmento: t.fragmento! })),
      precios: (crudo.precios ?? []).filter((p) => p.tipo && citado(p.fragmento)).map((p) => ({ tipo: p.tipo!, fragmento: p.fragmento! })),
    };
  } catch {
    return null;
  }
}

// Métricas de laboratorio para el análisis SEO: carga del contenido principal (LCP) y estabilidad (CLS).
export async function metricasMovil(apiKey: string, url: string, organizacionId: string): Promise<{ lcpMs: number | null; cls: number | null }> {
  const q = new URLSearchParams({ url, strategy: "mobile", category: "performance", key: apiKey });
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(90_000) });
  await registrarUso(organizacionId, "google_pagespeed", "runPagespeed", 0);
  if (!res.ok) return { lcpMs: null, cls: null };
  const d = (await res.json()) as { lighthouseResult?: { audits?: Record<string, { numericValue?: number }> } };
  const a = d.lighthouseResult?.audits ?? {};
  const lcp = a["largest-contentful-paint"]?.numericValue;
  const cls = a["cumulative-layout-shift"]?.numericValue;
  return { lcpMs: typeof lcp === "number" ? Math.round(lcp) : null, cls: typeof cls === "number" ? Math.round(cls * 1000) / 1000 : null };
}
