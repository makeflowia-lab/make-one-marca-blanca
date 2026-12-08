// ─────────────────────────────────────────────────────────────────────────────────────────────
//  CONFIGURACIÓN DE TU MARCA — es el único archivo de código que tienes que llenar.
//  Cambia cada valor "Tu …" por tus datos. Lo demás (llaves, base de datos) va en .env.local.
//  Guía paso a paso: GUIA-INSTALACION.md
// ─────────────────────────────────────────────────────────────────────────────────────────────

export const MARCA = {
  /** Nombre de tu empresa o marca. Sale en el panel, en los informes, en los correos y en el plan. */
  empresa: "Tu Empresa",

  /** Frase corta bajo tu nombre en el encabezado del informe (p. ej. "Agencia de marketing digital"). */
  lema: "Tu lema o giro",

  /** Ciudad que sale en el pie de página de los informes y de las páginas legales. */
  ciudad: "Tu ciudad, Tu estado, México",

  /** Tu sitio web principal (se usa para identificar al robot que revisa sitios). */
  sitioWeb: "https://tu-sitio.com",

  /**
   * Dirección pública donde vivirá la app, SIN diagonal al final (p. ej. "https://diagnostico.tu-dominio.com").
   * Los enlaces de los informes por correo y el PDF se arman con ella.
   * IMPORTANTE: pon la misma dirección en wrangler.jsonc → "vars" → "URL_APP".
   */
  urlApp: "https://diagnostico.tu-dominio.com",

  /**
   * Dominio que registraste en CARTO para tu llave de mapas (p. ej. "tu-dominio.com"). La llave solo se
   * usa en ese dominio y sus subdominios; en otro, CARTO la rechazaría.
   */
  dominioMapas: "tu-dominio.com",

  /** Correo de contacto que ve un usuario si algo falla al eliminar su cuenta. */
  correoSoporte: "soporte@tu-dominio.com",

  /** Ciudad cuyos tribunales resuelven controversias (términos y condiciones). */
  jurisdiccion: "Tu ciudad, Tu estado",

  /** Dónde empieza el mapa si el navegador no comparte la ubicación (por omisión: Ciudad de México). */
  centroMapa: { lat: 19.4326, lng: -99.1332, zoom: 12.5 },

  /** Ejemplos que se ven en los campos de búsqueda. */
  ejemploNegocio: "Veterinaria Mendoza, Tu ciudad",
  ejemploBusqueda: "veterinaria en Tu ciudad",
} as const;

/** ¿Este host es tu dominio de mapas (o un subdominio)? Ahí sí viaja la llave de CARTO. */
export function esDominioMapas(host: string): boolean {
  const h = host.replace(/:\d+$/, "").toLowerCase();
  const d = MARCA.dominioMapas.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}
