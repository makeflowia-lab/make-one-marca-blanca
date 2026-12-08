import "server-only";
import { parse, type HTMLElement } from "node-html-parser";
import { fetchPublico } from "@/shared/lib/fetch-publico";
import { MARCA } from "@/config/marca";

// Lectura de un sitio web público con fetch: portada y hasta dos páginas internas (contacto y
// tratamientos). Cada hecho se guarda con su evidencia (URL y fragmento). Se identifica como bot,
// respeta robots.txt y no lee más de 2 MB por página. Solo visita sitios públicos (fetchPublico: nada
// de red interna, ni siquiera tras una redirección).

export const AGENTE = `Mozilla/5.0 (compatible; MakeOneBot/0.1; +${MARCA.sitioWeb})`;
const LIMITE_BYTES = 2_000_000;

export type Evidencia = { url: string; fragmento?: string };

export type HechosSitio = {
  url: string;
  urlFinal?: string;
  ok: boolean;
  error?: string;
  leidoEn: string;
  paginas: string[];
  https: boolean;
  viewport: boolean;
  telefonoClicable: boolean;
  telefonos: { enlazados: string[]; comoTexto: string[]; evidencia?: Evidencia };
  whatsapp: { enlaces: number; numeros: string[]; prellenado: boolean; evidencia?: Evidencia };
  reserva: { proveedor: string; evidencia: Evidencia } | null;
  formulario: { hay: boolean; evidencia?: Evidencia };
  tratamientos: { paginas: { url: string; texto: string }[]; mencionados: string[] };
  precios: { hay: boolean; tipo?: "Precios" | "Financiamiento" | "Precio de valoración"; evidencia?: Evidencia };
  medicion: { ids: string[]; plataforma?: string };
  datosEstructurados: { telefonos: string[] };
  sinIa: boolean;
  texto?: string;
};


const RESERVAS: [RegExp, string][] = [
  [/doctoralia\.|docplanner\./i, "Doctoralia"],
  [/agendapro\./i, "AgendaPro"],
  [/bewe\./i, "Bewe"],
  [/calendly\.com/i, "Calendly"],
  [/setmore\.com/i, "Setmore"],
  [/simplybook\./i, "SimplyBook"],
  [/fresha\.com/i, "Fresha"],
  [/reservo\./i, "Reservo"],
  [/dentalink\./i, "Dentalink"],
  [/booksy\.com/i, "Booksy"],
  [/cal\.com\//i, "Cal.com"],
  [/wix\.com\/(bookings|booking)|\/book-online|bookings-checkout/i, "Reservas de Wix"],
];

const PLATAFORMAS: [RegExp, string][] = [
  [/static\.wixstatic\.com|wix\.com/i, "Wix"],
  [/squarespace\.com/i, "Squarespace"],
  [/wp-content\//i, "WordPress"],
  [/cdn\.shopify\.com/i, "Shopify"],
  [/webflow\.com/i, "Webflow"],
  [/godaddy|img1\.wsimg\.com/i, "GoDaddy"],
];

const soloDigitos = (s: string) => s.replace(/\D/g, "");
// Número mexicano a 10 dígitos (quita 52 y el 1 de celulares viejos).
function normalizaTel(s: string): string | null {
  let d = soloDigitos(s);
  if (d.startsWith("521") && d.length === 13) d = d.slice(3);
  else if (d.startsWith("52") && d.length === 12) d = d.slice(2);
  return d.length === 10 ? d : null;
}

const recortar = (t: string, n = 160) => (t.length > n ? `${t.slice(0, n - 1)}…` : t).replace(/\s+/g, " ").trim();

async function descargar(url: string): Promise<{ html: string; urlFinal: string } | { error: string }> {
  try {
    const res = await fetchPublico(url, {
      headers: { "User-Agent": AGENTE, Accept: "text/html,application/xhtml+xml", "Accept-Language": "es-MX,es;q=0.9" },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return { error: `El sitio respondió ${res.status}.` };
    const tipo = res.headers.get("content-type") ?? "";
    if (!tipo.includes("html")) return { error: "No es una página web (HTML)." };
    const lector = res.body?.getReader();
    if (!lector) return { error: "Respuesta vacía." };
    const trozos: Uint8Array[] = [];
    let total = 0;
    while (total < LIMITE_BYTES) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
      total += value.length;
    }
    await lector.cancel().catch(() => {});
    return { html: Buffer.concat(trozos).toString("utf8"), urlFinal: res.url || url };
  } catch (e) {
    return { error: motivoFalla(e) };
  }
}

// Por qué no abrió, en palabras (muchos sitios registrados en el DENUE ya no existen).
function motivoFalla(e: unknown): string {
  if (e instanceof Error && e.name === "TimeoutError") return "El sitio no respondió en 12 segundos.";
  const causa = e instanceof Error ? (e.cause as { code?: string; message?: string } | undefined) : undefined;
  const codigo = causa?.code ?? "";
  if (codigo === "ENOTFOUND" || codigo === "EAI_AGAIN") return "El dominio no existe o ya no está activo.";
  if (codigo === "DESTINO_BLOQUEADO") return "La dirección no es de un sitio público.";
  if (codigo === "ECONNREFUSED" || codigo === "ECONNRESET") return "El servidor del sitio rechazó la conexión.";
  if (/CERT|SSL|TLS/i.test(codigo + (causa?.message ?? ""))) return "El sitio tiene un problema con su certificado de seguridad.";
  return "No se pudo abrir el sitio.";
}

// robots.txt: ¿nos deja leer la raíz? ¿declara que no quiere entrada a IA (Content-Signal)?
async function leerRobots(origen: string): Promise<{ permitido: boolean; sinIa: boolean }> {
  try {
    const res = await fetchPublico(`${origen}/robots.txt`, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(6_000) });
    if (!res.ok) return { permitido: true, sinIa: false };
    const texto = (await res.text()).slice(0, 50_000);
    const sinIa = /content-signal:[^\n]*ai-input\s*=\s*no/i.test(texto);
    let aplica = false;
    let permitido = true;
    for (const linea of texto.split(/\r?\n/)) {
      const [k, ...resto] = linea.split(":");
      const clave = k?.trim().toLowerCase();
      const valor = resto.join(":").trim();
      if (clave === "user-agent") aplica = valor === "*" || /makeonebot/i.test(valor);
      else if (aplica && clave === "disallow" && valor === "/") permitido = false;
      else if (aplica && clave === "allow" && valor === "/") permitido = true;
    }
    return { permitido, sinIa };
  } catch {
    return { permitido: true, sinIa: false };
  }
}

function hechosDePagina(raiz: HTMLElement, html: string, url: string, claves: string[]) {
  const enlaces = raiz.querySelectorAll("a[href]").map((a) => ({ href: a.getAttribute("href") ?? "", texto: recortar(a.text, 80) }));
  const texto = raiz.querySelector("body")?.structuredText ?? raiz.structuredText;

  const tel = enlaces.filter((e) => e.href.toLowerCase().startsWith("tel:"));
  const enlazados = [...new Set(tel.map((e) => normalizaTel(e.href)).filter(Boolean) as string[])];
  const enTexto = [...texto.matchAll(/(?:\+?52[\s.-]*)?(?:\(?\d{2,3}\)?[\s.-]*)\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b|\b\d{3}[\s.-]?\d{3}[\s.-]?\d{4}\b/g)]
    .map((m) => ({ tel: normalizaTel(m[0]), crudo: m[0] }))
    .filter((t) => t.tel) as { tel: string; crudo: string }[];
  const comoTexto = [...new Set(enTexto.map((t) => t.tel).filter((t) => !enlazados.includes(t)))];
  const fraseTel = enTexto.find((t) => !enlazados.includes(t.tel));

  const wa = enlaces.filter((e) => /wa\.me\/|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp:\/\/|chat\.whatsapp\.com/i.test(e.href));
  const numerosWa = [
    ...new Set(
      wa
        .map((e) => {
          const m = e.href.match(/wa\.me\/\+?(\d+)|phone=\+?(\d+)/i);
          return m ? normalizaTel(m[1] ?? m[2] ?? "") : null;
        })
        .filter(Boolean) as string[],
    ),
  ];
  const prellenado = wa.some((e) => /[?&]text=/i.test(e.href));

  let reserva: HechosSitio["reserva"] = null;
  const fuentesReserva = [...enlaces.map((e) => e.href), ...raiz.querySelectorAll("iframe[src],script[src]").map((n) => n.getAttribute("src") ?? "")];
  for (const [re, proveedor] of RESERVAS) {
    const hallado = fuentesReserva.find((f) => re.test(f));
    if (hallado) {
      reserva = { proveedor, evidencia: { url, fragmento: recortar(hallado, 120) } };
      break;
    }
  }
  if (!reserva) {
    const cta = enlaces.find((e) => /agend(a|ar) (tu |su |una )?cita|reserv(a|ar) (tu |su |una )?cita|book(ing)? online/i.test(e.texto));
    if (cta) reserva = { proveedor: "Formulario propio", evidencia: { url, fragmento: cta.texto } };
  }

  const forms = raiz.querySelectorAll("form").filter((f) => {
    const campos = f.querySelectorAll("input,textarea");
    const busqueda = f.getAttribute("role") === "search" || campos.every((c) => (c.getAttribute("type") ?? "") === "search" || /search|buscar|\bs\b/i.test(c.getAttribute("name") ?? ""));
    return !busqueda && (f.querySelector("textarea") || f.querySelector('input[type="email"]') || f.querySelector('input[type="tel"]'));
  });
  const formularioWix = /wixforms|wix-forms|"formId"/i.test(html);

  const baseUrl = new URL(url);
  const internas = enlaces
    .map((e) => {
      try {
        const u = new URL(e.href, baseUrl);
        return u.hostname.replace(/^www\./, "") === baseUrl.hostname.replace(/^www\./, "") ? { url: u.origin + u.pathname, texto: e.texto } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean) as { url: string; texto: string }[];
  const paginasTratamiento = [
    ...new Map(
      internas
        .filter(
          (e) =>
            (claves.some((t) => (e.url + " " + e.texto).toLowerCase().includes(t)) || /\/(servicio|tratamiento|producto)s?\//i.test(e.url)) &&
            e.url.replace(/\/$/, "") !== baseUrl.origin,
        )
        .map((e) => [e.url.replace(/\/$/, ""), e]),
    ).values(),
  ];
  const minus = texto.toLowerCase();
  const mencionados = claves.filter((t) => minus.includes(t));

  const precio = texto.match(/(desde|precio|costo|valoraci[oó]n)[^\n]{0,40}\$\s?\d[\d,.]*|\$\s?\d[\d,.]*\s?(mxn|pesos)?/i);
  const financ = texto.match(/meses sin intereses|\bmsi\b|financiamiento|pagos (chiquitos|mensuales|a meses)|plan(es)? de pago/i);
  const valoracion = texto.match(/valoraci[oó]n (gratis|sin costo|gratuita)|consulta (gratis|sin costo|gratuita)/i);
  const precios: HechosSitio["precios"] = precio
    ? { hay: true, tipo: "Precios", evidencia: { url, fragmento: recortar(precio[0], 100) } }
    : valoracion
      ? { hay: true, tipo: "Precio de valoración", evidencia: { url, fragmento: recortar(valoracion[0], 100) } }
      : financ
        ? { hay: true, tipo: "Financiamiento", evidencia: { url, fragmento: recortar(financ[0], 100) } }
        : { hay: false };

  const ids = [
    ...new Set(
      [
        ...html.matchAll(/\b(GTM-[A-Z0-9]{4,10})\b/g),
        ...html.matchAll(/\b(G-[A-Z0-9]{6,12})\b/g),
        ...html.matchAll(/\b(AW-\d{6,12})\b/g),
        ...html.matchAll(/\b(UA-\d{4,10}-\d{1,3})\b/g),
      ].map((m) => m[1]),
    ),
  ];
  const pixel = [...html.matchAll(/fbq\(\s*['"]init['"]\s*,\s*['"](\d{6,20})['"]/g)].map((m) => `Meta ${m[1]}`);
  const plataforma = PLATAFORMAS.find(([re]) => re.test(html))?.[1];

  const jsonLd = raiz
    .querySelectorAll('script[type="application/ld+json"]')
    .flatMap((s) => [...s.text.matchAll(/"telephone"\s*:\s*"([^"]+)"/g)].map((m) => normalizaTel(m[1])))
    .filter(Boolean) as string[];

  return {
    texto,
    viewport: Boolean(raiz.querySelector('meta[name="viewport"]')),
    telefonos: {
      enlazados,
      comoTexto,
      evidencia: fraseTel ? { url, fragmento: recortar(fraseTel.crudo, 60) } : tel[0] ? { url, fragmento: tel[0].href } : undefined,
    },
    whatsapp: { enlaces: wa.length, numeros: numerosWa, prellenado, evidencia: wa[0] ? { url, fragmento: recortar(wa[0].href, 120) } : undefined },
    reserva,
    formulario: forms.length || formularioWix ? { hay: true, evidencia: { url, fragmento: "Formulario con campo de mensaje, correo o teléfono" } } : { hay: false },
    paginasTratamiento,
    mencionados,
    precios,
    ids: [...ids, ...pixel],
    plataforma,
    jsonLd: [...new Set(jsonLd)],
    internas,
  };
}

export function sitioVacio(url: string, error: string): HechosSitio {
  return {
    url,
    ok: false,
    error,
    leidoEn: new Date().toISOString(),
    paginas: [],
    https: url.startsWith("https://"),
    viewport: false,
    telefonoClicable: false,
    telefonos: { enlazados: [], comoTexto: [] },
    whatsapp: { enlaces: 0, numeros: [], prellenado: false },
    reserva: null,
    formulario: { hay: false },
    tratamientos: { paginas: [], mencionados: [] },
    precios: { hay: false },
    medicion: { ids: [] },
    datosEstructurados: { telefonos: [] },
    sinIa: false,
  };
}

// Lee un sitio. `profundo` agrega hasta 2 páginas internas (para el negocio diagnosticado). `claves`:
// palabras que delatan una página de servicio en su giro (src/features/giros/familias.ts).
export async function leerSitio(url: string, profundo: boolean, claves: string[]): Promise<HechosSitio> {
  let origen: string;
  try {
    origen = new URL(url).origin;
  } catch {
    return sitioVacio(url, "La dirección del sitio no es válida.");
  }
  const robots = await leerRobots(origen);
  if (!robots.permitido) return sitioVacio(url, "Su robots.txt no permite leerlo; se respetó.");

  const portada = await descargar(url);
  if ("error" in portada) return sitioVacio(url, portada.error);
  const raiz = parse(portada.html);
  const p0 = hechosDePagina(raiz, portada.html, portada.urlFinal, claves);

  const paginas = [portada.urlFinal];
  const extras: ReturnType<typeof hechosDePagina>[] = [];
  if (profundo) {
    const candidatas = [
      p0.internas.find((e) => /contact/i.test(e.url + e.texto)),
      p0.paginasTratamiento[0] ?? p0.internas.find((e) => /servicio|tratamiento|producto|men[uú]/i.test(e.url + e.texto)),
    ].filter(Boolean) as { url: string }[];
    for (const c of [...new Map(candidatas.map((c) => [c.url, c])).values()].slice(0, 2)) {
      const d = await descargar(c.url);
      if ("error" in d) continue;
      paginas.push(d.urlFinal);
      extras.push(hechosDePagina(parse(d.html), d.html, d.urlFinal, claves));
    }
  }
  const todas = [p0, ...extras];
  const enlazados = [...new Set(todas.flatMap((p) => p.telefonos.enlazados))];
  const comoTexto = [...new Set(todas.flatMap((p) => p.telefonos.comoTexto))].filter((t) => !enlazados.includes(t));
  const numerosWa = [...new Set(todas.flatMap((p) => p.whatsapp.numeros))];

  return {
    url,
    urlFinal: portada.urlFinal,
    ok: true,
    leidoEn: new Date().toISOString(),
    paginas,
    https: portada.urlFinal.startsWith("https://"),
    viewport: p0.viewport,
    telefonoClicable: enlazados.length > 0,
    telefonos: { enlazados, comoTexto, evidencia: todas.find((p) => p.telefonos.evidencia)?.telefonos.evidencia },
    whatsapp: {
      enlaces: todas.reduce((a, p) => a + p.whatsapp.enlaces, 0),
      numeros: numerosWa,
      prellenado: todas.some((p) => p.whatsapp.prellenado),
      evidencia: todas.find((p) => p.whatsapp.evidencia)?.whatsapp.evidencia,
    },
    reserva: todas.find((p) => p.reserva)?.reserva ?? null,
    formulario: todas.find((p) => p.formulario.hay)?.formulario ?? { hay: false },
    tratamientos: {
      paginas: [...new Map(todas.flatMap((p) => p.paginasTratamiento).map((e) => [e.url, e])).values()].slice(0, 30),
      mencionados: [...new Set(todas.flatMap((p) => p.mencionados))],
    },
    precios: todas.find((p) => p.precios.hay)?.precios ?? { hay: false },
    medicion: { ids: [...new Set(todas.flatMap((p) => p.ids))], plataforma: p0.plataforma },
    datosEstructurados: { telefonos: [...new Set(todas.flatMap((p) => p.jsonLd))] },
    sinIa: robots.sinIa,
    texto: todas.map((p) => p.texto).join("\n").slice(0, 20_000),
  };
}

// ¿Abre esta página ahora? Para confirmar el sitio registrado antes de crear el expediente.
export async function comprobarSitio(url: string): Promise<{ abre: boolean; motivo?: string; urlFinal?: string }> {
  let origen: string;
  try {
    origen = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).toString();
  } catch {
    return { abre: false, motivo: "La dirección no es válida." };
  }
  const r = await descargar(origen);
  return "error" in r ? { abre: false, motivo: r.error } : { abre: true, urlFinal: r.urlFinal };
}
