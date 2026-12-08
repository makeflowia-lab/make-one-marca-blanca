// Proveedores que se configuran en Configuración → Proveedores.
//
// Make One no usa Google Maps (decisión del dueño, 30-sep-2026): el mapa sale de CARTO
// (OpenStreetMap) y los negocios de datos abiertos (DENUE y Overture). Así ninguna regla de los
// términos de Google Maps Platform condiciona qué se guarda, qué lee el modelo o qué se exporta.
//
// "publica": la llave termina en el navegador (restringida por dominio desde el panel del
// proveedor). "servidor": solo se usa en el servidor y nunca se manda al navegador.

export type GrupoProveedor = "base" | "sitios" | "entrega";

export type CampoProveedor = {
  clave: string;
  etiqueta: string;
  ayuda?: string;
  opciones?: { valor: string; etiqueta: string }[];
  secreto: boolean;
  opcional?: boolean;
};

export type Proveedor = {
  id: string;
  nombre: string;
  grupo: GrupoProveedor;
  para: string;
  exposicion: "publica" | "servidor";
  costo: string;
  dondeSacarla: { texto: string; url: string };
  campos: CampoProveedor[];
  // Si hay una comprobación automática gratuita al guardar.
  prueba: boolean;
};

export const GRUPOS: Record<GrupoProveedor, { titulo: string; nota: string }> = {
  base: {
    titulo: "Mapa y datos abiertos",
    nota: "De aquí salen el mapa y la competencia. Make One no usa Google Maps.",
  },
  sitios: {
    titulo: "Análisis de sitios web",
    nota: "Para revisar las páginas del negocio y de su competencia.",
  },
  entrega: {
    titulo: "Entrega del informe",
    nota: "Para mandar el informe en PDF por correo desde el expediente.",
  },
};

export const PROVEEDORES: Proveedor[] = [
  {
    id: "carto_basemaps",
    nombre: "CARTO Basemaps",
    grupo: "base",
    para: "El mapa de la vista \"Mi ubicación\" y del informe (datos de OpenStreetMap).",
    exposicion: "publica",
    costo:
      "Gratis hasta 1 millón de tiles al mes para uso comercial (Make One lo es); arriba, USD 500 al mes. Pedir una llave propia, declarada comercial, para tu dominio y sus subdominios (el de src/config/marca.ts → dominioMapas); no reutilizar la de otro proyecto.",
    dondeSacarla: { texto: "carto.com/basemaps/apikey", url: "https://carto.com/basemaps/apikey" },
    campos: [{ clave: "apiKey", etiqueta: "API key", secreto: true }],
    prueba: false,
  },
  {
    id: "inegi_denue",
    nombre: "INEGI · DENUE",
    grupo: "base",
    para: "Consultas puntuales al directorio oficial de unidades económicas (búsqueda por radio, ficha, conteo). La competencia sale de la copia del DENUE cargada en la base; el token solo hace falta para consultar en vivo.",
    exposicion: "servidor",
    costo: "Gratis. INEGI entrega el token por correo al registrarse. Citar \"Fuente: INEGI, DENUE\" con su edición.",
    dondeSacarla: { texto: "inegi.org.mx/servicios/api_denue.html", url: "https://www.inegi.org.mx/servicios/api_denue.html" },
    campos: [{ clave: "token", etiqueta: "Token", secreto: true }],
    prueba: false,
  },
  {
    id: "cloudflare_browser_run",
    nombre: "Cloudflare Browser Run",
    grupo: "sitios",
    para: "Abrir cada sitio como un celular, tomar capturas y leer su contenido.",
    exposicion: "servidor",
    costo: "Tiene capa gratuita; se cobra por tiempo de navegador arriba de ella.",
    dondeSacarla: { texto: "dash.cloudflare.com → API Tokens", url: "https://dash.cloudflare.com/profile/api-tokens" },
    campos: [
      { clave: "accountId", etiqueta: "Account ID", secreto: false },
      { clave: "apiToken", etiqueta: "API token (permiso Browser Rendering)", secreto: true },
    ],
    prueba: true,
  },
  {
    id: "modelo_lenguaje",
    nombre: "Modelo de lenguaje",
    grupo: "sitios",
    para: "Leer el texto de los sitios y redactar los hallazgos de sitio para revisión humana.",
    exposicion: "servidor",
    costo: "Por uso. Por defecto un modelo económico; cambiarlo solo si la prueba de calidad lo pide.",
    dondeSacarla: { texto: "openrouter.ai/keys o Vercel AI Gateway", url: "https://openrouter.ai/keys" },
    campos: [
      {
        clave: "pasarela",
        etiqueta: "Pasarela",
        secreto: false,
        opciones: [
          { valor: "openrouter", etiqueta: "OpenRouter" },
          { valor: "vercel", etiqueta: "Vercel AI Gateway" },
        ],
      },
      { clave: "apiKey", etiqueta: "API key", secreto: true },
      { clave: "modelo", etiqueta: "Modelo", ayuda: "p. ej. openai/gpt-4.1-mini", secreto: false, opcional: true },
    ],
    prueba: false,
  },
  {
    id: "google_pagespeed",
    nombre: "PageSpeed Insights (Google)",
    grupo: "sitios",
    para: "Medición de carga del sitio en celular (prueba de laboratorio con fecha).",
    exposicion: "servidor",
    costo:
      "Es de Google pero sin costo: basta un proyecto de Google Cloud sin facturación vinculada, que no puede generar cargos. Sin llave Google responde con error de cupo.",
    dondeSacarla: { texto: "developers.google.com/speed/docs/insights/v5/get-started", url: "https://developers.google.com/speed/docs/insights/v5/get-started" },
    campos: [{ clave: "apiKey", etiqueta: "API key", secreto: true }],
    prueba: false,
  },
  {
    id: "correo_gmail",
    nombre: "Correo de envío (Gmail)",
    grupo: "entrega",
    para: "«Enviar PDF por correo»: el informe sale adjunto desde esta cuenta, que también es el destinatario por defecto.",
    exposicion: "servidor",
    costo: "Gratis con una cuenta de Gmail. Se usa una contraseña de aplicación (16 letras), no la contraseña normal de la cuenta.",
    dondeSacarla: { texto: "myaccount.google.com/apppasswords", url: "https://myaccount.google.com/apppasswords" },
    campos: [
      { clave: "usuario", etiqueta: "Correo de Gmail", secreto: false },
      { clave: "contrasena", etiqueta: "Contraseña de aplicación", secreto: true },
    ],
    prueba: true,
  },
];

export function proveedorPorId(id: string): Proveedor | undefined {
  return PROVEEDORES.find((p) => p.id === id);
}
