// Reglas del análisis SEO (sin red ni base: se prueban aparte). Cada revisión dice "bien", "mejorar"
// o "falta" con su evidencia; no hay calificación global ni promesa de posiciones. Las razones citan
// la documentación de Google Search Central y la de Web Vitals.
import type { Pagina, Rastreo } from "./rastreo";
import { normalizar } from "../../shared/lib/texto.ts";
import { MARCA } from "@/config/marca";

export type EstadoRevision = "bien" | "mejorar" | "falta" | "sin_medir";
export type Revision = {
  codigo: string;
  categoria: string;
  nombre: string;
  estado: EstadoRevision;
  prioridad: "alta" | "media" | "baja";
  evidencia: string;
  porQue: string;
  accion: string;
  quien: string;
  esfuerzo: "bajo" | "medio" | "proyecto";
};

export const CATEGORIAS = ["Que los buscadores la lean", "Contenido", "Estructura", "Negocio local", "Velocidad", "Compartir en redes"] as const;

type Opciones = { palabraClave?: string | null; ciudad?: string | null; claves?: string[]; lcpMs?: number | null; cls?: number | null };

const recorta = (t: string, n = 70) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const ruta = (u: string) => {
  try {
    const x = new URL(u);
    return x.pathname === "/" ? x.host : x.pathname;
  } catch {
    return u;
  }
};

export function revisarSeo(r: Rastreo, o: Opciones = {}): Revision[] {
  if (!r.ok || !r.paginas.length) return [];
  const p0 = r.paginas[0];
  const todas = r.paginas;
  const out: Revision[] = [];
  const add = (x: Revision) => out.push(x);
  const pk = o.palabraClave ? normalizar(o.palabraClave) : "";
  const palabrasPk = pk.split(" ").filter((w) => w.length >= 3 && !["en", "de", "del", "los", "las"].includes(w));
  const contiene = (texto: string | null) => Boolean(texto && palabrasPk.length && palabrasPk.every((w) => normalizar(texto).includes(w)));
  const ciudad = o.ciudad ? normalizar(o.ciudad).split(" ")[0] : "";

  // ——— Que los buscadores la lean ———
  const noindex = /noindex/i.test(p0.robots ?? "");
  add({
    codigo: "SEO-IDX-01",
    categoria: CATEGORIAS[0],
    nombre: "La portada se puede indexar",
    estado: noindex ? "falta" : "bien",
    prioridad: "alta",
    evidencia: noindex ? `La portada tiene «${p0.robots}»: le pide a Google no mostrarla.` : "Sin instrucciones «noindex» en la portada.",
    porQue: "Una página con «noindex» no aparece en los resultados de Google (Google Search Central).",
    accion: "Quitar «noindex» de la portada y de las páginas que deben aparecer.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-IDX-02",
    categoria: CATEGORIAS[0],
    nombre: "Página segura (https) y redirección desde http",
    estado: !r.https ? "falta" : r.httpRedirigeHttps === false ? "mejorar" : "bien",
    prioridad: !r.https ? "alta" : "media",
    evidencia: !r.https
      ? `La página abre sin https (${r.urlFinal}).`
      : r.httpRedirigeHttps === false
        ? "Abre con https, pero la versión http no redirige a https."
        : "Abre con https" + (r.httpRedirigeHttps ? " y la versión http redirige a https." : "."),
    porQue: "Google usa https como una señal de posicionamiento y los navegadores marcan como «no segura» la página sin https.",
    accion: !r.https ? "Instalar un certificado de seguridad y servir todo por https." : "Redirigir permanentemente (301) toda la versión http a https.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-IDX-03",
    categoria: CATEGORIAS[0],
    nombre: "Mapa del sitio (sitemap.xml)",
    estado: r.sitemap.url ? "bien" : "falta",
    prioridad: "media",
    evidencia: r.sitemap.url ? `${ruta(r.sitemap.url)} con ${r.sitemap.urls} direcciones${r.robotsTxt.sitemaps.length ? ", declarado en robots.txt" : ""}.` : "No encontramos sitemap.xml ni uno declarado en robots.txt.",
    porQue: "Un mapa del sitio le dice a Google qué páginas son importantes y ayuda a que las encuentre (Google Search Central).",
    accion: "Publicar un sitemap.xml con todas las páginas y declararlo en robots.txt.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-IDX-04",
    categoria: CATEGORIAS[0],
    nombre: "Archivo robots.txt",
    estado: r.robotsTxt.existe ? "bien" : "mejorar",
    prioridad: "baja",
    evidencia: r.robotsTxt.existe
      ? `Existe${r.robotsTxt.bloqueos.length ? ` y bloquea ${r.robotsTxt.bloqueos.slice(0, 3).join(", ")}` : " y no bloquea páginas"}.`
      : "No hay robots.txt.",
    porQue: "El robots.txt indica a los buscadores qué pueden rastrear y dónde está el mapa del sitio (Google Search Central).",
    accion: "Publicar un robots.txt que permita rastrear el sitio y declare el sitemap.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  const canonAjena = p0.canonica && (() => {
    try {
      return new URL(p0.canonica, r.urlFinal).hostname.replace(/^www\./, "") !== new URL(r.urlFinal).hostname.replace(/^www\./, "");
    } catch {
      return false;
    }
  })();
  add({
    codigo: "SEO-IDX-05",
    categoria: CATEGORIAS[0],
    nombre: "Dirección canónica de la portada",
    estado: canonAjena ? "falta" : p0.canonica ? "bien" : "mejorar",
    prioridad: canonAjena ? "alta" : "baja",
    evidencia: canonAjena ? `La portada declara como principal otra dirección: ${p0.canonica}.` : p0.canonica ? `Declara ${ruta(new URL(p0.canonica, r.urlFinal).toString())}.` : "No declara dirección canónica.",
    porQue: "La etiqueta canónica le dice a Google cuál es la versión principal de una página cuando hay varias parecidas (Google Search Central).",
    accion: canonAjena ? "Corregir la etiqueta canónica para que apunte a su propio dominio." : "Agregar una etiqueta canónica en cada página.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-IDX-06",
    categoria: CATEGORIAS[0],
    nombre: "Enlaces rotos",
    estado: r.enlacesRevisados === 0 ? "sin_medir" : r.rotos.length ? "mejorar" : "bien",
    prioridad: "media",
    evidencia: r.enlacesRevisados === 0 ? "No hubo enlaces que revisar." : r.rotos.length ? `${r.rotos.length} de ${r.enlacesRevisados} enlaces revisados no abren: ${r.rotos.slice(0, 3).map((x) => ruta(x.url)).join(", ")}.` : `Los ${r.enlacesRevisados} enlaces revisados abren.`,
    porQue: "Un enlace roto corta el camino del visitante y de los buscadores hacia sus páginas.",
    accion: "Corregir o quitar los enlaces que no abren.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });

  // ——— Contenido ———
  const sinTitulo = todas.filter((p) => !p.titulo);
  const titulosRepetidos = todas.length - new Set(todas.map((p) => p.titulo ?? "")).size;
  const largoTitulo = p0.titulo?.length ?? 0;
  add({
    codigo: "SEO-CON-01",
    categoria: CATEGORIAS[1],
    nombre: "Títulos de las páginas",
    estado: !p0.titulo ? "falta" : sinTitulo.length || titulosRepetidos || largoTitulo < 20 || largoTitulo > 65 ? "mejorar" : "bien",
    prioridad: !p0.titulo ? "alta" : "media",
    evidencia: !p0.titulo
      ? "La portada no tiene título."
      : `Portada: «${recorta(p0.titulo)}» (${largoTitulo} caracteres).${titulosRepetidos ? ` ${titulosRepetidos + 1} páginas repiten título.` : ""}${sinTitulo.length ? ` ${sinTitulo.length} páginas sin título.` : ""}`,
    porQue: "El título es el texto que Google suele mostrar como enlace en los resultados; conviene que sea único y describa la página (Google Search Central).",
    accion: "Un título único por página, de 30 a 60 caracteres, con el servicio y la ciudad.",
    quien: `su proveedor web o ${MARCA.empresa}`,
    esfuerzo: "bajo",
  });
  const sinDesc = todas.filter((p) => !p.descripcion);
  const largoDesc = p0.descripcion?.length ?? 0;
  add({
    codigo: "SEO-CON-02",
    categoria: CATEGORIAS[1],
    nombre: "Descripciones de las páginas",
    estado: !p0.descripcion ? "falta" : sinDesc.length || largoDesc < 70 || largoDesc > 170 ? "mejorar" : "bien",
    prioridad: "media",
    evidencia: !p0.descripcion ? "La portada no tiene descripción (meta description)." : `Portada: «${recorta(p0.descripcion, 90)}» (${largoDesc} caracteres).${sinDesc.length ? ` ${sinDesc.length} de ${todas.length} páginas sin descripción.` : ""}`,
    porQue: "Google puede usar la descripción como el texto bajo el enlace en los resultados; una buena descripción invita a entrar (Google Search Central).",
    accion: "Una descripción única por página, de 70 a 160 caracteres, que diga qué ofrece y dónde.",
    quien: `su proveedor web o ${MARCA.empresa}`,
    esfuerzo: "bajo",
  });
  const sinH1 = todas.filter((p) => p.h1.length === 0);
  const variosH1 = todas.filter((p) => p.h1.length > 1);
  add({
    codigo: "SEO-CON-03",
    categoria: CATEGORIAS[1],
    nombre: "Encabezado principal (H1)",
    estado: p0.h1.length === 0 ? "falta" : sinH1.length || variosH1.length ? "mejorar" : "bien",
    prioridad: "media",
    evidencia: p0.h1.length ? `Portada: «${recorta(p0.h1[0])}»${p0.h1.length > 1 ? ` y ${p0.h1.length - 1} H1 más` : ""}.${sinH1.length ? ` ${sinH1.length} páginas sin H1.` : ""}` : "La portada no tiene encabezado H1.",
    porQue: "Los encabezados ayudan a que personas y buscadores entiendan de qué trata cada página (Google Search Central).",
    accion: "Un solo H1 por página que diga el servicio principal; subtemas en H2.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  if (palabrasPk.length) {
    const enTitulo = contiene(p0.titulo);
    const enH1 = p0.h1.some((h) => contiene(h));
    const enTexto = contiene(p0.texto);
    add({
      codigo: "SEO-CON-04",
      categoria: CATEGORIAS[1],
      nombre: `Búsqueda «${o.palabraClave}» en la portada`,
      estado: enTitulo && (enH1 || enTexto) ? "bien" : enTitulo || enH1 || enTexto ? "mejorar" : "falta",
      prioridad: "media",
      evidencia: `En el título: ${enTitulo ? "sí" : "no"} · en el H1: ${enH1 ? "sí" : "no"} · en el texto: ${enTexto ? "sí" : "no"}.`,
      porQue: "Google busca que la página responda a lo que la persona escribió; usar sus mismas palabras donde corresponde ayuda a que la relacione (Google Search Central).",
      accion: `Usar «${o.palabraClave}» de forma natural en el título, el H1 y el primer párrafo.`,
      quien: `su proveedor web o ${MARCA.empresa}`,
      esfuerzo: "bajo",
    });
  }
  if (ciudad) {
    const conCiudad = normalizar(`${p0.titulo ?? ""} ${p0.h1.join(" ")} ${p0.texto}`).includes(ciudad);
    add({
      codigo: "SEO-CON-05",
      categoria: CATEGORIAS[1],
      nombre: "Menciona su ciudad",
      estado: conCiudad ? "bien" : "mejorar",
      prioridad: "media",
      evidencia: conCiudad ? `La portada menciona «${o.ciudad}».` : `La portada no menciona «${o.ciudad}».`,
      porQue: "En búsquedas locales Google combina relevancia, distancia y popularidad; decir dónde está ayuda a la relevancia (Ayuda de Google).",
      accion: "Mencionar la ciudad y la zona en el título, el texto y el pie de página.",
      quien: `su proveedor web o ${MARCA.empresa}`,
      esfuerzo: "bajo",
    });
  }
  add({
    codigo: "SEO-CON-06",
    categoria: CATEGORIAS[1],
    nombre: "Cantidad de texto en la portada",
    estado: p0.palabras >= 300 ? "bien" : p0.palabras >= 120 ? "mejorar" : "falta",
    prioridad: p0.palabras < 120 ? "media" : "baja",
    evidencia: `${p0.palabras} palabras en la portada.`,
    porQue: "Con poco texto, a Google le cuesta entender qué ofrece la página y para quién.",
    accion: "Explicar en la portada qué hace, para quién, dónde y cómo contactar (300 palabras o más).",
    quien: `${MARCA.empresa} o usted`,
    esfuerzo: "medio",
  });
  const claves = o.claves ?? [];
  const paginasServicio = todas.slice(1).filter((p) => /servicio|tratamiento|producto|men[uú]/i.test(p.url) || claves.some((k) => normalizar(`${p.url} ${p.titulo ?? ""}`).includes(normalizar(k))));
  add({
    codigo: "SEO-CON-07",
    categoria: CATEGORIAS[1],
    nombre: "Páginas propias por servicio",
    estado: paginasServicio.length >= 2 ? "bien" : paginasServicio.length === 1 ? "mejorar" : "falta",
    prioridad: "media",
    evidencia: paginasServicio.length ? `Encontramos ${paginasServicio.length}: ${paginasServicio.slice(0, 3).map((p) => ruta(p.url)).join(", ")}.` : "No encontramos páginas dedicadas a un servicio.",
    porQue: "Una página por servicio responde a búsquedas concretas y le da a Google una página clara que mostrar para cada una.",
    accion: "Una página por servicio principal: qué incluye, para quién es, precio o «desde» y cómo contratarlo.",
    quien: `${MARCA.empresa} o su proveedor web`,
    esfuerzo: "medio",
  });

  // ——— Estructura ———
  add({
    codigo: "SEO-EST-01",
    categoria: CATEGORIAS[2],
    nombre: "Versión para celular",
    estado: p0.viewport ? "bien" : "falta",
    prioridad: "alta",
    evidencia: p0.viewport ? "La portada declara la etiqueta de versión móvil (viewport)." : "Sin etiqueta viewport: en el celular se ve como página de escritorio.",
    porQue: "Google usa la versión para celular de la página para indexarla y posicionarla (indexación móvil primero).",
    accion: "Un diseño adaptable al celular.",
    quien: "su proveedor web",
    esfuerzo: "medio",
  });
  const imgs = todas.reduce((a, p) => a + p.imagenes, 0);
  const sinAlt = todas.reduce((a, p) => a + p.imagenesSinAlt, 0);
  const pctAlt = imgs ? Math.round(((imgs - sinAlt) / imgs) * 100) : 100;
  add({
    codigo: "SEO-EST-02",
    categoria: CATEGORIAS[2],
    nombre: "Texto alternativo en imágenes",
    estado: !imgs ? "sin_medir" : pctAlt >= 80 ? "bien" : pctAlt >= 40 ? "mejorar" : "falta",
    prioridad: "baja",
    evidencia: imgs ? `${imgs - sinAlt} de ${imgs} imágenes tienen texto alternativo (${pctAlt}%).` : "Las páginas revisadas no tienen imágenes.",
    porQue: "Google usa el texto alternativo para entender de qué es cada imagen; también lo leen las personas con lector de pantalla.",
    accion: "Describir cada imagen en su texto alternativo (qué muestra, sin rellenar de palabras clave).",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-EST-03",
    categoria: CATEGORIAS[2],
    nombre: "Enlaces entre sus páginas",
    estado: p0.enlacesInternos.length >= 3 ? "bien" : "mejorar",
    prioridad: "baja",
    evidencia: `La portada enlaza ${p0.enlacesInternos.length} páginas internas.`,
    porQue: "Los enlaces internos ayudan a Google a descubrir las páginas y a entender cuáles son importantes.",
    accion: "Enlazar desde la portada a cada servicio y a contacto.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-EST-04",
    categoria: CATEGORIAS[2],
    nombre: "Idioma declarado",
    estado: p0.lang ? "bien" : "mejorar",
    prioridad: "baja",
    evidencia: p0.lang ? `lang="${p0.lang}".` : "La página no declara su idioma.",
    porQue: "Declarar el idioma ayuda a buscadores y lectores de pantalla a tratar bien el contenido.",
    accion: 'Agregar lang="es" (o "es-MX") a la página.',
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });

  // ——— Negocio local ———
  const tiposLocales = /LocalBusiness|Dentist|MedicalClinic|Physician|VeterinaryCare|Restaurant|Store|AutoRepair|BeautySalon|HealthAndBeautyBusiness|LegalService|Attorney|Hotel|LodgingBusiness|ProfessionalService|HomeAndConstructionBusiness|FoodEstablishment|SportsActivityLocation|ExerciseGym|Organization/i;
  const jsonLd = todas.map((p) => p.jsonLd);
  const conLocal = jsonLd.find((j) => j.tipos.some((t) => tiposLocales.test(t)));
  add({
    codigo: "SEO-LOC-01",
    categoria: CATEGORIAS[3],
    nombre: "Datos estructurados de negocio local",
    estado: conLocal ? "bien" : "falta",
    prioridad: "media",
    evidencia: conLocal ? `Declara ${conLocal.tipos.filter((t) => tiposLocales.test(t)).join(", ")}.` : "No declara datos estructurados de negocio (LocalBusiness).",
    porQue: "Con datos estructurados de negocio local, Google entiende su nombre, dirección, teléfono y horario sin adivinar (Google Search Central).",
    accion: "Agregar datos estructurados LocalBusiness (o el tipo de su giro) con nombre, dirección, teléfono, horario y coordenadas.",
    quien: `su proveedor web o ${MARCA.empresa}`,
    esfuerzo: "bajo",
  });
  if (conLocal) {
    const faltan = [!conLocal.nombre && "nombre", !conLocal.direccion && "dirección", !conLocal.telefono && "teléfono", !conLocal.horario && "horario"].filter(Boolean) as string[];
    add({
      codigo: "SEO-LOC-02",
      categoria: CATEGORIAS[3],
      nombre: "Datos del negocio completos",
      estado: faltan.length ? "mejorar" : "bien",
      prioridad: "baja",
      evidencia: faltan.length ? `Faltan en los datos estructurados: ${faltan.join(", ")}.` : "Tiene nombre, dirección, teléfono y horario.",
      porQue: "Google recomienda que la información del negocio sea completa y precisa (Ayuda de Google).",
      accion: `Completar ${faltan.join(", ") || "los datos"} en los datos estructurados.`,
      quien: "su proveedor web",
      esfuerzo: "bajo",
    });
  }
  const tels = [...new Set(todas.flatMap((p) => p.telefonosEnlazados))];
  const telDatos = jsonLd.find((j) => j.telefono)?.telefono ?? null;
  add({
    codigo: "SEO-LOC-03",
    categoria: CATEGORIAS[3],
    nombre: "Teléfono clicable y consistente",
    estado: !tels.length ? "falta" : telDatos && !tels.includes(telDatos) ? "mejorar" : "bien",
    prioridad: "media",
    evidencia: !tels.length
      ? "Ningún teléfono se puede tocar para llamar."
      : `Teléfonos clicables: ${tels.join(", ")}.${telDatos ? ` En datos estructurados: ${telDatos}${tels.includes(telDatos) ? " (coincide)" : " (no coincide)"}.` : ""}`,
    porQue: "Google pide que la información del negocio sea la misma en todos lados; y en el celular, llamar debe ser un toque.",
    accion: "Un mismo número, clicable, en la página y en los datos estructurados.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });

  // ——— Velocidad ———
  const lentos = todas.filter((p) => p.ms > 1500);
  add({
    codigo: "SEO-VEL-01",
    categoria: CATEGORIAS[4],
    nombre: "Respuesta del servidor",
    estado: p0.ms <= 800 ? "bien" : p0.ms <= 1800 ? "mejorar" : "falta",
    prioridad: p0.ms > 1800 ? "media" : "baja",
    evidencia: `La portada respondió en ${(p0.ms / 1000).toFixed(1)} s${lentos.length > 1 ? `; ${lentos.length} páginas tardaron más de 1.5 s` : ""} (medido desde nuestro servidor).`,
    porQue: "Un servidor lento retrasa todo lo demás; Google recomienda que la página cargue rápido, sobre todo en celular.",
    accion: "Revisar el alojamiento, activar caché y compresión.",
    quien: "su proveedor web",
    esfuerzo: "medio",
  });
  add({
    codigo: "SEO-VEL-02",
    categoria: CATEGORIAS[4],
    nombre: "Carga del contenido principal en celular (LCP)",
    estado: typeof o.lcpMs !== "number" ? "sin_medir" : o.lcpMs <= 2500 ? "bien" : o.lcpMs <= 4000 ? "mejorar" : "falta",
    prioridad: typeof o.lcpMs === "number" && o.lcpMs > 4000 ? "media" : "baja",
    evidencia: typeof o.lcpMs === "number" ? `${(o.lcpMs / 1000).toFixed(1)} s en la prueba de laboratorio de PageSpeed.` : "Sin medir: se mide con la llave de PageSpeed (Configuración).",
    porQue: "Google considera buena una carga del contenido principal de 2.5 s o menos y deficiente la de más de 4 s (Web Vitals).",
    accion: "Optimizar la imagen principal y el alojamiento.",
    quien: "su proveedor web",
    esfuerzo: "medio",
  });
  add({
    codigo: "SEO-VEL-03",
    categoria: CATEGORIAS[4],
    nombre: "Estabilidad visual al cargar (CLS)",
    estado: typeof o.cls !== "number" ? "sin_medir" : o.cls <= 0.1 ? "bien" : o.cls <= 0.25 ? "mejorar" : "falta",
    prioridad: "baja",
    evidencia: typeof o.cls === "number" ? `${o.cls.toFixed(2)} en la prueba de laboratorio de PageSpeed.` : "Sin medir: se mide con la llave de PageSpeed (Configuración).",
    porQue: "Google considera bueno un cambio de diseño acumulado de 0.1 o menos y deficiente el de más de 0.25 (Web Vitals).",
    accion: "Reservar espacio para imágenes y anuncios para que la página no «brinque» al cargar.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });

  // ——— Compartir en redes ———
  add({
    codigo: "SEO-SOC-01",
    categoria: CATEGORIAS[5],
    nombre: "Vista previa al compartir (Open Graph)",
    estado: p0.og.titulo && p0.og.imagen ? "bien" : p0.og.titulo || p0.og.imagen ? "mejorar" : "falta",
    prioridad: "baja",
    evidencia: `Título para compartir: ${p0.og.titulo ? "sí" : "no"} · imagen para compartir: ${p0.og.imagen ? "sí" : "no"}.`,
    porQue: "WhatsApp y Facebook usan estas etiquetas para mostrar la tarjeta del enlace cuando alguien comparte su página.",
    accion: "Agregar og:title, og:description y og:image a cada página.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  add({
    codigo: "SEO-SOC-02",
    categoria: CATEGORIAS[5],
    nombre: "Icono del sitio (favicon)",
    estado: p0.favicon ? "bien" : "mejorar",
    prioridad: "baja",
    evidencia: p0.favicon ? "Declara un icono." : "No declara icono del sitio.",
    porQue: "Google muestra el icono del sitio junto al resultado; sin él aparece uno genérico.",
    accion: "Agregar el logotipo como icono del sitio.",
    quien: "su proveedor web",
    esfuerzo: "bajo",
  });
  return out;
}

// Lo mismo, reducido a los puntos que se comparan con el grupo (solo portada).
export const PUNTOS_COMPARABLES: { codigo: string; nombre: string }[] = [
  { codigo: "SEO-IDX-02", nombre: "https" },
  { codigo: "SEO-IDX-03", nombre: "Mapa del sitio" },
  { codigo: "SEO-CON-01", nombre: "Título" },
  { codigo: "SEO-CON-02", nombre: "Descripción" },
  { codigo: "SEO-CON-03", nombre: "H1" },
  { codigo: "SEO-CON-04", nombre: "Búsqueda en portada" },
  { codigo: "SEO-EST-01", nombre: "Versión para celular" },
  { codigo: "SEO-EST-02", nombre: "Texto alternativo" },
  { codigo: "SEO-LOC-01", nombre: "Datos de negocio local" },
  { codigo: "SEO-SOC-01", nombre: "Vista previa al compartir" },
];

export function resumenPaginas(p: Pagina[]) {
  return p.map((x) => ({ url: x.url, estado: x.estado, titulo: x.titulo, h1: x.h1[0] ?? null, palabras: x.palabras, ms: x.ms }));
}
