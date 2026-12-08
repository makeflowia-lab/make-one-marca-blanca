import "server-only";
import { parse } from "node-html-parser";
import { AGENTE } from "@/features/analisis/sitio";
import { fetchPublico } from "@/shared/lib/fetch-publico";

// Rastreo para el análisis SEO: la portada y hasta 7 páginas internas, más robots.txt, el mapa del
// sitio, la redirección de http a https y una muestra de enlaces para detectar rotos. Se identifica
// como bot, respeta robots.txt y lee como máximo 2 MB por página. Solo visita sitios públicos
// (fetchPublico): ni la dirección escrita ni sus enlaces, mapas o redirecciones llegan a la red interna.

const LIMITE = 2_000_000;
const MAX_PAGINAS = 8;

export type Pagina = {
  url: string;
  estado: number;
  ms: number;
  titulo: string | null;
  descripcion: string | null;
  robots: string | null; // meta robots + X-Robots-Tag
  canonica: string | null;
  h1: string[];
  h2: number;
  lang: string | null;
  viewport: boolean;
  imagenes: number;
  imagenesSinAlt: number;
  og: { titulo: boolean; imagen: boolean };
  favicon: boolean;
  jsonLd: { tipos: string[]; nombre: boolean; direccion: boolean; telefono: string | null; horario: boolean };
  telefonosEnlazados: string[];
  palabras: number;
  texto: string;
  enlacesInternos: string[];
  enlacesExternos: string[];
};

export type Rastreo = {
  inicio: string;
  urlFinal: string;
  ok: boolean;
  error?: string;
  https: boolean;
  httpRedirigeHttps: boolean | null;
  robotsTxt: { existe: boolean; bloqueaTodo: boolean; sitemaps: string[]; bloqueos: string[] };
  sitemap: { url: string | null; urls: number };
  paginas: Pagina[];
  rotos: { url: string; estado: number | string }[];
  enlacesRevisados: number;
  leidoEn: string;
};

async function obtener(url: string, opciones: { manual?: boolean; tiempo?: number } = {}) {
  const t0 = Date.now();
  try {
    const res = await fetchPublico(url, {
      headers: { "User-Agent": AGENTE, Accept: "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "es-MX,es;q=0.9" },
      redirect: opciones.manual ? "manual" : "follow",
      signal: AbortSignal.timeout(opciones.tiempo ?? 12_000),
    });
    const ms = Date.now() - t0;
    if (opciones.manual) return { estado: res.status, urlFinal: res.url || url, headers: res.headers, html: "", ms };
    const lector = res.body?.getReader();
    const trozos: Uint8Array[] = [];
    let total = 0;
    while (lector && total < LIMITE) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
      total += value.length;
    }
    await lector?.cancel().catch(() => {});
    return { estado: res.status, urlFinal: res.url || url, headers: res.headers, html: Buffer.concat(trozos).toString("utf8"), ms };
  } catch (e) {
    const causa = e instanceof Error ? ((e.cause as { code?: string } | undefined)?.code ?? e.name) : "error";
    return { estado: 0, urlFinal: url, headers: new Headers(), html: "", ms: Date.now() - t0, error: String(causa) };
  }
}

const soloDigitos = (s: string) => s.replace(/\D/g, "").replace(/^52(1)?(?=\d{10}$)/, "");

function leerPagina(url: string, estado: number, ms: number, html: string, cabeceras: Headers): Pagina {
  const raiz = parse(html);
  const meta = (nombre: string) => raiz.querySelector(`meta[name="${nombre}"]`)?.getAttribute("content")?.trim() ?? null;
  const prop = (nombre: string) => Boolean(raiz.querySelector(`meta[property="${nombre}"]`)?.getAttribute("content"));
  const base = new URL(url);
  const internos = new Set<string>();
  const externos = new Set<string>();
  for (const a of raiz.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    if (/^(mailto|tel|javascript|whatsapp):|^#/i.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      if (u.hostname.replace(/^www\./, "") === base.hostname.replace(/^www\./, "")) internos.add(u.toString());
      else externos.add(u.toString());
    } catch {
      /* enlace inválido */
    }
  }
  const imgs = raiz.querySelectorAll("img");
  const bloques = raiz.querySelectorAll('script[type="application/ld+json"]').map((s) => s.text);
  const tipos = new Set<string>();
  let nombre = false;
  let direccion = false;
  let telefono: string | null = null;
  let horario = false;
  const recorrer = (nodo: unknown) => {
    if (Array.isArray(nodo)) return nodo.forEach(recorrer);
    if (!nodo || typeof nodo !== "object") return;
    const o = nodo as Record<string, unknown>;
    const t = o["@type"];
    for (const x of Array.isArray(t) ? t : t ? [t] : []) tipos.add(String(x));
    if (typeof o.name === "string" && o.name) nombre = true;
    if (o.address) direccion = true;
    if (typeof o.telephone === "string") telefono = soloDigitos(o.telephone);
    if (o.openingHours || o.openingHoursSpecification) horario = true;
    Object.values(o).forEach(recorrer);
  };
  for (const b of bloques) {
    try {
      recorrer(JSON.parse(b));
    } catch {
      /* JSON-LD inválido */
    }
  }
  const texto = (raiz.querySelector("body")?.structuredText ?? "").replace(/\s+/g, " ").trim();
  return {
    url,
    estado,
    ms,
    titulo: raiz.querySelector("title")?.text.trim() || null,
    descripcion: meta("description"),
    robots: [meta("robots"), cabeceras.get("x-robots-tag")].filter(Boolean).join(", ") || null,
    canonica: raiz.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
    h1: raiz.querySelectorAll("h1").map((h) => h.text.replace(/\s+/g, " ").trim()).filter(Boolean),
    h2: raiz.querySelectorAll("h2").length,
    lang: raiz.querySelector("html")?.getAttribute("lang") ?? null,
    viewport: Boolean(raiz.querySelector('meta[name="viewport"]')),
    imagenes: imgs.length,
    imagenesSinAlt: imgs.filter((i) => !(i.getAttribute("alt") ?? "").trim()).length,
    og: { titulo: prop("og:title"), imagen: prop("og:image") },
    favicon: Boolean(raiz.querySelector('link[rel~="icon"]')),
    jsonLd: { tipos: [...tipos], nombre, direccion, telefono, horario },
    telefonosEnlazados: [...new Set(raiz.querySelectorAll('a[href^="tel:"]').map((a) => soloDigitos(a.getAttribute("href") ?? "")).filter(Boolean))],
    palabras: texto ? texto.split(" ").length : 0,
    texto: texto.slice(0, 20_000),
    enlacesInternos: [...internos].slice(0, 200),
    enlacesExternos: [...externos].slice(0, 100),
  };
}

async function robots(origen: string): Promise<Rastreo["robotsTxt"]> {
  const r = await obtener(`${origen}/robots.txt`, { tiempo: 6_000 });
  if (r.estado !== 200 || /<html/i.test(r.html.slice(0, 500))) return { existe: false, bloqueaTodo: false, sitemaps: [], bloqueos: [] };
  let aplica = false;
  const bloqueos: string[] = [];
  const sitemaps: string[] = [];
  for (const linea of r.html.split(/\r?\n/)) {
    const [k, ...resto] = linea.split(":");
    const clave = k?.trim().toLowerCase();
    const valor = resto.join(":").trim();
    if (clave === "sitemap" && valor) sitemaps.push(valor);
    else if (clave === "user-agent") aplica = valor === "*" || /makeonebot/i.test(valor);
    else if (aplica && clave === "disallow" && valor) bloqueos.push(valor);
  }
  return { existe: true, bloqueaTodo: bloqueos.includes("/"), sitemaps, bloqueos };
}

async function mapaDelSitio(origen: string, declarados: string[]): Promise<Rastreo["sitemap"]> {
  for (const url of [...declarados, `${origen}/sitemap.xml`, `${origen}/sitemap_index.xml`].slice(0, 4)) {
    const r = await obtener(url, { tiempo: 8_000 });
    if (r.estado === 200 && /<(urlset|sitemapindex)/i.test(r.html)) return { url, urls: (r.html.match(/<loc>/gi) ?? []).length };
  }
  return { url: null, urls: 0 };
}

// `soloPortada`: para los sitios del grupo (comparación rápida).
export async function rastrear(entrada: string, soloPortada = false): Promise<Rastreo> {
  const inicio = /^https?:\/\//i.test(entrada) ? entrada : `https://${entrada}`;
  const vacio = (error: string): Rastreo => ({
    inicio,
    urlFinal: inicio,
    ok: false,
    error,
    https: inicio.startsWith("https://"),
    httpRedirigeHttps: null,
    robotsTxt: { existe: false, bloqueaTodo: false, sitemaps: [], bloqueos: [] },
    sitemap: { url: null, urls: 0 },
    paginas: [],
    rotos: [],
    enlacesRevisados: 0,
    leidoEn: new Date().toISOString(),
  });
  let origen: string;
  try {
    origen = new URL(inicio).origin;
  } catch {
    return vacio("La dirección no es válida.");
  }
  const [portada, robotsTxt] = await Promise.all([obtener(inicio), robots(origen)]);
  if (portada.estado === 0) {
    const motivo =
      portada.error === "ENOTFOUND" ? "El dominio no existe o ya no está activo." : portada.error === "DESTINO_BLOQUEADO" ? "La dirección no es de un sitio público." : "No se pudo abrir el sitio.";
    return vacio(motivo);
  }
  if (portada.estado >= 400) return vacio(`El sitio respondió ${portada.estado}.`);
  if (robotsTxt.bloqueaTodo) return { ...vacio("Su robots.txt no permite rastrearlo; se respetó."), robotsTxt };

  const final = new URL(portada.urlFinal);
  const paginas = [leerPagina(portada.urlFinal, portada.estado, portada.ms, portada.html, portada.headers)];
  const permitido = (u: string) => !robotsTxt.bloqueos.some((b) => b !== "/" && new URL(u).pathname.startsWith(b));

  if (!soloPortada) {
    // Primero las páginas que suelen importar (servicios, contacto, nosotros), luego el resto.
    const candidatas = paginas[0].enlacesInternos
      .filter((u) => u.replace(/\/$/, "") !== portada.urlFinal.replace(/\/$/, "") && !/\.(pdf|jpe?g|png|gif|webp|zip|docx?|xlsx?)$/i.test(u) && permitido(u))
      .sort((a, b) => Number(/servicio|tratamiento|producto|contacto|nosotros|about|men[uú]/i.test(b)) - Number(/servicio|tratamiento|producto|contacto|nosotros|about|men[uú]/i.test(a)))
      .slice(0, MAX_PAGINAS - 1);
    const leidas = await Promise.all(candidatas.map((u) => obtener(u)));
    leidas.forEach((r, i) => {
      if (r.estado >= 200 && r.estado < 400 && r.html) paginas.push(leerPagina(r.urlFinal || candidatas[i], r.estado, r.ms, r.html, r.headers));
    });
  }

  // Redirección de http a https y mapa del sitio.
  const [http, sitemap] = await Promise.all([
    final.protocol === "https:" ? obtener(`http://${final.host}${final.pathname}`, { manual: true, tiempo: 6_000 }) : Promise.resolve(null),
    mapaDelSitio(origen, robotsTxt.sitemaps),
  ]);
  const httpRedirigeHttps = http ? (http.estado >= 300 && http.estado < 400 ? /^https:/i.test(http.headers.get("location") ?? "") : http.estado === 0 ? null : false) : null;

  // Enlaces rotos: una muestra de hasta 25 enlaces de las páginas leídas.
  const rotos: Rastreo["rotos"] = [];
  let enlacesRevisados = 0;
  if (!soloPortada) {
    const muestra = [...new Set(paginas.flatMap((p) => [...p.enlacesInternos, ...p.enlacesExternos]))].filter((u) => !paginas.some((p) => p.url === u)).slice(0, 25);
    enlacesRevisados = muestra.length;
    for (let i = 0; i < muestra.length; i += 5) {
      const r = await Promise.all(muestra.slice(i, i + 5).map((u) => obtener(u, { tiempo: 8_000 })));
      r.forEach((x, j) => {
        if (x.estado === 0 ? x.error === "ENOTFOUND" : x.estado >= 400 && x.estado !== 403 && x.estado !== 429) rotos.push({ url: muestra[i + j], estado: x.estado || "no existe" });
      });
    }
  }

  return {
    inicio,
    urlFinal: portada.urlFinal,
    ok: true,
    https: final.protocol === "https:",
    httpRedirigeHttps,
    robotsTxt,
    sitemap,
    paginas,
    rotos,
    enlacesRevisados,
    leidoEn: new Date().toISOString(),
  };
}
