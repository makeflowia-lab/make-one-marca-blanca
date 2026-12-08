// Motor de reglas del diagnóstico (sin base de datos: se prueba aparte).
//
// - Matriz: hechos lado a lado; "brecha" solo cuando la mayoría del grupo tiene algo que el negocio
//   no, "ventaja" en el caso contrario. No hay suma ni calificación global.
// - Oportunidades: una regla escrita de antemano, solo con evidencia; siete partes cada una.
// - Fortalezas: las mismas reglas cuando el negocio las cumple.
// - Prioridad por regla pública: alta si afecta el contacto de quien ya lo encontró; media si afecta
//   cómo lo encuentran o lo eligen; baja si es técnica y no hay brecha con el grupo.
import type { HechosSitio } from "./sitio";
import { MARCA } from "@/config/marca";

// Cómo se nombra el giro en los textos (src/features/giros/familias.ts → nombresDe).
export type Giro = { plural: string; salud: boolean; servicio: "tratamiento" | "servicio" | "platillo"; busquedas: string[] };
export const GIRO_GENERICO: Giro = { plural: "negocios del mismo giro", salud: false, servicio: "servicio", busquedas: [] };
const plurales = { tratamiento: "tratamientos", servicio: "servicios", platillo: "platillos" } as const;

export type Render = { visible: boolean; primeroPx: number | null } | null;
export type Medicion = "Propia" | "Del proveedor" | "No detectada";

export type SitioComparado = {
  clave: string; // "negocio" o letra del competidor
  nombre: string;
  sitio: HechosSitio | null; // null = no tiene sitio propio
  render?: Render;
  lcpMs?: number | null;
  medicion?: Medicion;
};

export type Marca = "brecha" | "ventaja" | null;
export type FilaMatriz = { factor: string; clave: string; celdas: { clave: string; texto: string }[]; marca: Marca };

const leible = (s: SitioComparado) => Boolean(s.sitio?.ok);
const seg = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// Medición: un identificador que aparece en dos o más sitios del grupo es del proveedor, no del dueño.
export function clasificarMedicion(sitios: SitioComparado[]): void {
  const cuenta = new Map<string, number>();
  for (const s of sitios) for (const id of new Set(s.sitio?.medicion.ids ?? [])) cuenta.set(id, (cuenta.get(id) ?? 0) + 1);
  for (const s of sitios) {
    if (!s.sitio?.ok) continue;
    const ids = s.sitio.medicion.ids;
    if (!ids.length) s.medicion = "No detectada";
    else s.medicion = ids.some((id) => (cuenta.get(id) ?? 0) === 1) ? "Propia" : "Del proveedor";
  }
}

type Factor = {
  clave: string;
  factor: string;
  aplica: (negocio: SitioComparado) => boolean;
  tiene: (s: SitioComparado) => boolean | null;
  texto: (s: SitioComparado) => string;
};

export const FACTORES: Factor[] = [
  {
    clave: "whatsapp",
    factor: "WhatsApp directo",
    aplica: () => true,
    tiene: (s) => (s.sitio!.whatsapp.enlaces > 0),
    texto: (s) => (s.sitio!.whatsapp.enlaces > 0 ? (s.sitio!.whatsapp.numeros.length > 1 ? `Sí, ${s.sitio!.whatsapp.numeros.length} números` : "Sí") : "No"),
  },
  {
    clave: "arriba",
    factor: "Contacto visible sin desplazarse",
    aplica: (n) => n.render !== undefined && n.render !== null,
    tiene: (s) => (s.render ? s.render.visible : null),
    texto: (s) => (s.render ? (s.render.visible ? "Sí" : "No") : "Sin medir"),
  },
  {
    clave: "telefono",
    factor: "Teléfono clicable",
    aplica: () => true,
    tiene: (s) => s.sitio!.telefonoClicable,
    texto: (s) => (s.sitio!.telefonoClicable ? "Sí" : s.sitio!.telefonos.comoTexto.length ? "No, solo texto" : "No"),
  },
  {
    clave: "reserva",
    factor: "Reserva en línea",
    aplica: () => true,
    tiene: (s) => Boolean(s.sitio!.reserva),
    texto: (s) => s.sitio!.reserva?.proveedor ?? "No",
  },
  {
    clave: "formulario",
    factor: "Formulario de contacto",
    aplica: () => true,
    tiene: (s) => s.sitio!.formulario.hay,
    texto: (s) => (s.sitio!.formulario.hay ? "Sí" : "No"),
  },
  {
    clave: "tratamientos",
    factor: "Servicios con página propia",
    aplica: () => true,
    tiene: (s) => s.sitio!.tratamientos.paginas.length > 0,
    texto: (s) => String(s.sitio!.tratamientos.paginas.length),
  },
  {
    clave: "precios",
    factor: "Precios o financiamiento",
    aplica: () => true,
    tiene: (s) => s.sitio!.precios.hay,
    texto: (s) => s.sitio!.precios.tipo ?? "No",
  },
  {
    clave: "carga",
    factor: "Carga en celular (laboratorio)",
    aplica: (n) => typeof n.lcpMs === "number",
    tiene: (s) => (typeof s.lcpMs === "number" ? s.lcpMs <= 4000 : null),
    texto: (s) => (typeof s.lcpMs === "number" ? seg(s.lcpMs) : "Sin medir"),
  },
  {
    clave: "medicion",
    factor: "Medición propia",
    aplica: () => true,
    tiene: (s) => s.medicion === "Propia",
    texto: (s) => s.medicion ?? "No detectada",
  },
];

export type Comparacion = { filas: FilaMatriz[]; ventajas: number; brechas: number; iguales: number; conSitio: number; mayoria: Record<string, { tienen: number; de: number }> };

export function comparar(negocio: SitioComparado, grupo: SitioComparado[], giro: Giro = GIRO_GENERICO): Comparacion {
  const filas: FilaMatriz[] = [];
  const mayoria: Comparacion["mayoria"] = {};
  let ventajas = 0;
  let brechas = 0;
  let iguales = 0;
  const conSitio = grupo.filter(leible);
  if (!leible(negocio)) return { filas, ventajas, brechas, iguales, conSitio: conSitio.length, mayoria };
  for (const f of FACTORES) {
    if (!f.aplica(negocio)) continue;
    const valores = conSitio.map((s) => f.tiene(s)).filter((v): v is boolean => v !== null);
    const tienen = valores.filter(Boolean).length;
    mayoria[f.clave] = { tienen, de: valores.length };
    const suyo = f.tiene(negocio);
    let marca: Marca = null;
    if (valores.length && suyo !== null) {
      if (!suyo && tienen > valores.length / 2) marca = "brecha";
      else if (suyo && tienen < valores.length / 2) marca = "ventaja";
    }
    if (marca === "brecha") brechas++;
    else if (marca === "ventaja") ventajas++;
    else iguales++;
    filas.push({
      factor: f.clave === "tratamientos" ? `${plurales[giro.servicio][0].toUpperCase()}${plurales[giro.servicio].slice(1)} con página propia` : f.factor,
      clave: f.clave,
      marca,
      celdas: [negocio, ...grupo].map((s) => ({ clave: s.clave, texto: leible(s) ? f.texto(s) : "—" })),
    });
  }
  return { filas, ventajas, brechas, iguales, conSitio: conSitio.length, mayoria };
}

export type Prioridad = "alta" | "media" | "baja";
export type Hallazgo = {
  codigo: string;
  tipo: "oportunidad" | "fortaleza";
  prioridad: Prioridad | null;
  partes: {
    hallazgo: string;
    evidencia: string;
    porQue: string;
    oportunidad: string;
    accion: string;
    quien: string;
    esfuerzo: "bajo" | "medio" | "proyecto";
    noSignifica: string;
    categoria: string;
    certeza: "Medido" | "Inferido";
  };
  evidencia: Record<string, unknown>;
};

const INEGI_CEL = "97.3% de quienes usan internet en México se conecta con un celular (INEGI, ENDUTIH 2025).";
const INEGI_MSJ = "90.6% de quienes usan smartphone en México usa mensajería instantánea (INEGI, 2025).";

function deGrupo(m: { tienen: number; de: number } | undefined, plural: string, singular = plural) {
  if (!m || !m.de) return "";
  if (m.tienen === 0) return ` Ninguno de los ${m.de} negocios del grupo con sitio lo hace.`;
  return ` ${m.tienen} de los ${m.de} negocios del grupo con sitio ${m.tienen === 1 ? singular : plural}.`;
}

// Oportunidades y fortalezas del negocio frente a su grupo.
export function evaluar(negocio: SitioComparado, grupo: SitioComparado[], fechaTexto: string, giro: Giro = GIRO_GENERICO): Hallazgo[] {
  const cmp = comparar(negocio, grupo, giro);
  const servicios = plurales[giro.servicio];
  const s = negocio.sitio;
  const out: Hallazgo[] = [];
  const fechaSitio = `(página analizada el ${fechaTexto})`;

  if (!s || !s.ok) {
    const conSitio = grupo.filter(leible).length;
    out.push({
      codigo: "SIT-01",
      tipo: "oportunidad",
      prioridad: "media",
      partes: {
        hallazgo: s
          ? `La página que tiene registrada (${s.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}) no abre.`
          : "No encontramos una página web propia de su negocio.",
        evidencia: s
          ? `${s.error ?? "Sin respuesta"} Probado el ${fechaTexto}.${conSitio ? ` Cerca de usted, ${conSitio} ${conSitio === 1 ? "negocio" : "negocios"} de su mismo giro sí ${conSitio === 1 ? "tiene" : "tienen"} una página que abre.` : ""}`
          : `Ni el DENUE ni Overture registran un sitio propio y no se capturó uno. Cerca de usted, ${conSitio} ${conSitio === 1 ? "negocio" : "negocios"} de su mismo giro sí ${conSitio === 1 ? "publica" : "publican"} el suyo.`,
        porQue: INEGI_CEL,
        oportunidad: `Que quien lo busque en el celular encuentre sus ${servicios} y pueda escribirle con un toque.`,
        accion: s
          ? "Recuperar o renovar el dominio, o una página nueva pensada para el celular con WhatsApp y llamada a la vista."
          : "Una página pensada para el celular, con WhatsApp, llamada y agenda a la vista.",
        quien: MARCA.empresa,
        esfuerzo: "proyecto",
        noSignifica: "No sabemos cuántos clientes lo buscan en internet; eso solo lo sabe usted.",
        categoria: "Presencia",
        certeza: "Medido",
      },
      evidencia: { url: s?.url ?? null, error: s?.error ?? null },
    });
    return out;
  }

  const m = cmp.mayoria;
  const brecha = (clave: string) => cmp.filas.find((f) => f.clave === clave)?.marca === "brecha";

  // CONT-01 — teléfono como texto, sin enlace para llamar.
  if (s.telefonos.comoTexto.length && !s.telefonoClicable) {
    out.push({
      codigo: "CONT-01",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: "Su teléfono aparece como texto y no se puede tocar para llamar.",
        evidencia: `«${s.telefonos.evidencia?.fragmento ?? s.telefonos.comoTexto[0]}» en su página, sin enlace de llamada ${fechaSitio}.${deGrupo(m.telefono, "lo tienen clicable", "lo tiene clicable")}`,
        porQue: INEGI_CEL,
        oportunidad: "Que llamarle sea un solo toque.",
        accion: "Convertir el número en un enlace de llamada.",
        quien: "su proveedor web",
        esfuerzo: "bajo",
        noSignifica: "No significa que el número esté mal; solo que no se puede tocar.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { url: s.telefonos.evidencia?.url, fragmento: s.telefonos.evidencia?.fragmento },
    });
  }

  // CONT-02 — ningún contacto en la primera pantalla del celular (requiere render).
  if (negocio.render && !negocio.render.visible) {
    out.push({
      codigo: "CONT-02",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: "En el celular, la primera pantalla de su página no muestra cómo escribirle ni llamarle.",
        evidencia: `Render a 390×844 ${fechaSitio}.${negocio.render.primeroPx !== null ? ` El primer botón de contacto está a unos ${negocio.render.primeroPx.toLocaleString("en-US")} px del inicio.` : " No encontramos botones de contacto."}${deGrupo(m.arriba, "muestran WhatsApp o llamada en la primera pantalla", "muestra WhatsApp o llamada en la primera pantalla")}`,
        porQue: INEGI_CEL,
        oportunidad: "Que quien llegue a su página pueda escribirle con un toque.",
        accion: "Un botón fijo de WhatsApp y de llamada en la parte inferior de la pantalla.",
        quien: "su proveedor web",
        esfuerzo: "bajo",
        noSignifica: "No sabemos cuántas personas dejan su página; solo que el contacto no está a la vista.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { ...negocio.render },
    });
  }

  // CONT-03 — WhatsApp con varios números distintos o sin número visible.
  if (s.whatsapp.enlaces > 0 && (s.whatsapp.numeros.length > 1 || s.whatsapp.numeros.length === 0)) {
    const varios = s.whatsapp.numeros.length > 1;
    out.push({
      codigo: "CONT-03",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: varios ? `Su página ofrece ${s.whatsapp.numeros.length} números de WhatsApp distintos.` : "Su enlace de WhatsApp no deja ver a qué número se escribe.",
        evidencia: `${s.whatsapp.enlaces} enlaces de WhatsApp ${fechaSitio}.${s.whatsapp.prellenado ? " Traen mensaje prellenado." : " Sin mensaje prellenado."}`,
        porQue: INEGI_MSJ,
        oportunidad: "Que el cliente sepa a dónde escribe y empiece la conversación con un mensaje listo.",
        accion: "Un solo número de WhatsApp con un mensaje prellenado.",
        quien: "usted",
        esfuerzo: "bajo",
        noSignifica: "No sabemos quién contesta ni en cuánto tiempo; eso solo lo sabe usted.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { ...s.whatsapp.evidencia, numeros: s.whatsapp.numeros.length },
    });
  }

  // CONT-04 — sin WhatsApp directo y la mayoría del grupo sí.
  if (s.whatsapp.enlaces === 0 && brecha("whatsapp")) {
    out.push({
      codigo: "CONT-04",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: "Su página no tiene un enlace directo a WhatsApp.",
        evidencia: `Ningún enlace a wa.me ni a WhatsApp en las páginas leídas ${fechaSitio}.${deGrupo(m.whatsapp, "sí lo tienen", "sí lo tiene")}`,
        porQue: INEGI_MSJ,
        oportunidad: "Que le escriban por el canal que más usan sus clientes, con un toque.",
        accion: "Un enlace directo a WhatsApp con mensaje prellenado.",
        quien: "su proveedor web",
        esfuerzo: "bajo",
        noSignifica: "No significa que no atienda por WhatsApp; solo que su página no lo enlaza.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { paginas: s.paginas },
    });
  }

  // CONT-05 — el teléfono de los datos estructurados no coincide con el de los botones.
  const numerosContacto = new Set([...s.telefonos.enlazados, ...s.whatsapp.numeros]);
  if (s.datosEstructurados.telefonos.length && numerosContacto.size && !s.datosEstructurados.telefonos.some((t) => numerosContacto.has(t))) {
    out.push({
      codigo: "CONT-05",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: "El teléfono que su página declara para buscadores no coincide con el de sus botones.",
        evidencia: `Datos estructurados: ${s.datosEstructurados.telefonos.join(", ")}. Botones: ${[...numerosContacto].join(", ")} ${fechaSitio}.`,
        porQue: "Google indica que si la información no es precisa, el perfil puede no aparecer en búsquedas relevantes.",
        oportunidad: "Que el mismo número aparezca en todos lados.",
        accion: "Unificar el número en la página y en sus datos estructurados.",
        quien: "usted y su proveedor web",
        esfuerzo: "bajo",
        noSignifica: "No sabemos cuál de los números es el vigente; solo que no coinciden.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { estructurados: s.datosEstructurados.telefonos, botones: [...numerosContacto] },
    });
  }

  // CONT-06 — sin reserva en línea y la mayoría del grupo sí.
  if (!s.reserva && brecha("reserva")) {
    const proveedores = [...new Set(grupo.map((g) => g.sitio?.reserva?.proveedor).filter(Boolean))];
    out.push({
      codigo: "CONT-06",
      tipo: "oportunidad",
      prioridad: "alta",
      partes: {
        hallazgo: `Su página no permite agendar en línea;${deGrupo(m.reserva, "sí").replace(/\.$/, "")}.`,
        evidencia: `Sin enlace ni widget de reserva en las páginas leídas ${fechaSitio}.${proveedores.length ? ` El grupo usa ${proveedores.join(" y ")}.` : ""}`,
        porQue: giro.salud
          ? "Doctoralia reporta que 65.5% de los pacientes prefiere agendar en plataformas digitales (metodología no publicada)."
          : "La mayoría de su grupo ya permite reservar sin llamar; quien compara ve esa diferencia.",
        oportunidad: "Que un cliente pueda apartar su lugar también fuera de horario.",
        accion: "Una agenda en línea conectada a su calendario.",
        quien: MARCA.empresa,
        esfuerzo: "medio",
        noSignifica: "No sabemos si hoy agenda bien por WhatsApp; eso solo lo sabe usted.",
        categoria: "Contacto",
        certeza: "Medido",
      },
      evidencia: { proveedores },
    });
  }

  // OFE-01 — servicios sin página propia y la mayoría del grupo sí.
  if (!s.tratamientos.paginas.length && brecha("tratamientos")) {
    const rango = grupo.filter(leible).map((g) => g.sitio!.tratamientos.paginas.length).filter((n) => n > 0);
    out.push({
      codigo: "OFE-01",
      tipo: "oportunidad",
      prioridad: "media",
      partes: {
        hallazgo: s.tratamientos.mencionados.length
          ? `Sus ${servicios} se mencionan, pero no tienen página propia.`
          : `Su página no explica sus ${servicios} en páginas propias.`,
        evidencia: `${s.tratamientos.mencionados.length ? `Menciona ${s.tratamientos.mencionados.slice(0, 4).join(", ")}` : `Sin ${servicios} mencionados`} y ningún enlace a páginas de servicio ${fechaSitio}.${rango.length ? ` Los negocios del grupo que sí las tienen publican de ${Math.min(...rango)} a ${Math.max(...rango)}.` : ""}`,
        porQue: `La mayoría del grupo explica cada uno de sus ${servicios} en su propia página. No afirmamos que eso cambie su lugar en los buscadores.`,
        oportunidad: `Convencer a quien busca algo concreto${giro.busquedas[1] ? `, como «${giro.busquedas[1]}»` : ""}.`,
        accion: `Una página por cada uno de sus ${servicios} principales: qué incluye, para quién es y cómo contratarlo.`,
        quien: `${MARCA.empresa} o su proveedor web`,
        esfuerzo: "medio",
        noSignifica: `No sabemos cuántas personas buscan cada uno de sus ${servicios} en su ciudad.`,
        categoria: "Oferta",
        certeza: "Medido",
      },
      evidencia: { mencionados: s.tratamientos.mencionados },
    });
  }

  // OFE-02 — sin precios, "desde" ni financiamiento visibles.
  if (!s.precios.hay) {
    out.push({
      codigo: "OFE-02",
      tipo: "oportunidad",
      prioridad: "media",
      partes: {
        hallazgo: "Su página no muestra precios, un «desde» ni financiamiento.",
        evidencia: `Sin cifras en pesos, precio de valoración ni meses sin intereses en las páginas leídas ${fechaSitio}.${deGrupo(m.precios, "muestran alguno", "muestra alguno")}`,
        porQue: giro.salud
          ? "Doctoralia reporta que 55% de los pacientes revisa precios antes de agendar (metodología no publicada)."
          : "Un precio o un rango a la vista ayuda a que el cliente sepa qué esperar antes de escribir.",
        oportunidad: "Que el cliente sepa qué esperar antes de escribir.",
        accion: giro.salud ? "Publicar el precio de la consulta o valoración, o rangos por servicio." : "Publicar precios, un «desde» o rangos por servicio.",
        quien: "usted",
        esfuerzo: "bajo",
        noSignifica: "No sabemos si sus precios son competitivos; solo que no están a la vista.",
        categoria: "Oferta",
        certeza: "Medido",
      },
      evidencia: { paginas: s.paginas },
    });
  }

  // IMP-02 — carga del contenido principal de más de 4 s (requiere PageSpeed).
  if (typeof negocio.lcpMs === "number" && negocio.lcpMs > 4000) {
    const otros = grupo.map((g) => g.lcpMs).filter((v): v is number => typeof v === "number");
    out.push({
      codigo: "IMP-02",
      tipo: "oportunidad",
      prioridad: "media",
      partes: {
        hallazgo: `En una prueba de laboratorio, su página tardó ${seg(negocio.lcpMs)} en mostrar su contenido principal.`,
        evidencia: `PageSpeed Insights, celular simulado, ${fechaTexto}.${otros.length ? ` Grupo: ${otros.map(seg).join(", ")}.` : ""}`,
        porQue: "Con visitas reales, Google considera deficiente una carga de más de 4 s. Esta prueba de laboratorio no mide visitas reales, pero sirve para comparar.",
        oportunidad: "Que la página cargue antes de que el cliente pierda la paciencia.",
        accion: "Optimizar la imagen principal y revisar el alojamiento.",
        quien: "su proveedor web",
        esfuerzo: "medio",
        noSignifica: "Es una prueba de laboratorio; no mide la experiencia de sus visitantes reales.",
        categoria: "Primera impresión",
        certeza: "Medido",
      },
      evidencia: { lcpMs: negocio.lcpMs },
    });
  }

  // MED-01 — sin medición propia (solo del proveedor o ninguna).
  if (negocio.medicion !== "Propia") {
    out.push({
      codigo: "MED-01",
      tipo: "oportunidad",
      prioridad: brecha("medicion") ? "media" : "baja",
      partes: {
        hallazgo: "No detectamos una herramienta de medición propia en su página.",
        evidencia:
          negocio.medicion === "Del proveedor"
            ? `Las etiquetas de su página (${s.medicion.ids.slice(0, 3).join(", ")}) también aparecen en otros sitios del grupo: parecen de su proveedor ${fechaSitio}.`
            : `Sin Google Analytics, Tag Manager ni píxeles de publicidad en las páginas leídas${s.medicion.plataforma ? `; el sitio está hecho en ${s.medicion.plataforma}` : ""} ${fechaSitio}.`,
        porQue: "Sin medición a su nombre, ese dato depende de su proveedor o no existe.",
        oportunidad: "Saber qué parte de sus clientes nuevos llega por internet.",
        accion: "Medición con acceso a su nombre.",
        quien: MARCA.empresa,
        esfuerzo: "bajo",
        noSignifica: "Su plataforma puede darle estadísticas que no se ven desde fuera; vale la pena preguntar si tiene acceso.",
        categoria: "Medición",
        certeza: "Inferido",
      },
      evidencia: { ids: s.medicion.ids, plataforma: s.medicion.plataforma ?? null },
    });
  }

  // Fortalezas: lo que ya cumple, primero donde es ventaja frente al grupo.
  const fortalezas: { codigo: string; titulo: string; texto: string; clave: string }[] = [];
  const conSitio = cmp.conSitio;
  const sumar = (clave: string, codigo: string, titulo: string, texto: string) => {
    const f = cmp.filas.find((x) => x.clave === clave);
    const mm = m[clave];
    const extra =
      f?.marca === "ventaja" && mm
        ? mm.tienen === 0
          ? ` Ninguno de los ${mm.de} negocios del grupo con sitio lo tiene.`
          : ` Solo ${mm.tienen} de los ${mm.de} negocios del grupo con sitio lo ${mm.tienen === 1 ? "tiene" : "tienen"}.`
        : "";
    fortalezas.push({ codigo, titulo, texto: texto + extra, clave });
  };
  if (s.telefonoClicable) sumar("telefono", "CONT-01", "Su teléfono se puede tocar para llamar", `Enlace de llamada en su página ${fechaSitio}.`);
  if (s.whatsapp.enlaces > 0 && s.whatsapp.numeros.length <= 1) sumar("whatsapp", "CONT-04", "Tiene WhatsApp directo en su página", `${s.whatsapp.prellenado ? "Con mensaje prellenado. " : ""}${fechaSitio}.`);
  if (negocio.render?.visible) sumar("arriba", "CONT-02", "El contacto se ve en la primera pantalla del celular", `Render a 390×844 ${fechaSitio}.`);
  if (s.reserva) sumar("reserva", "CONT-06", `Permite agendar en línea con ${s.reserva.proveedor}`, `Enlace de reserva en su página ${fechaSitio}.`);
  if (s.formulario.hay) sumar("formulario", "CONT-00", "Tiene formulario de contacto", `En su página ${fechaSitio}.`);
  if (s.tratamientos.paginas.length) sumar("tratamientos", "OFE-01", `Explica sus ${servicios} en ${s.tratamientos.paginas.length} páginas propias`, `Enlazadas desde su página ${fechaSitio}.`);
  if (s.precios.hay) sumar("precios", "OFE-02", `Muestra ${s.precios.tipo?.toLowerCase() ?? "precios"} en su página`, `«${s.precios.evidencia?.fragmento ?? ""}» ${fechaSitio}.`);
  if (typeof negocio.lcpMs === "number" && negocio.lcpMs <= 2500) sumar("carga", "IMP-02", "Su página carga rápido en celular", `${seg(negocio.lcpMs)} en la prueba de laboratorio de PageSpeed, ${fechaTexto}.`);
  if (negocio.medicion === "Propia") sumar("medicion", "MED-01", "Tiene medición propia", `Etiquetas que no comparte con otros sitios del grupo ${fechaSitio}.`);
  const orden = (f: { clave: string }) => (cmp.filas.find((x) => x.clave === f.clave)?.marca === "ventaja" ? 0 : 1);
  fortalezas.sort((a, b) => orden(a) - orden(b));
  for (const f of fortalezas.slice(0, 6)) {
    out.push({
      codigo: `F-${f.codigo}`,
      tipo: "fortaleza",
      prioridad: null,
      partes: {
        hallazgo: f.titulo,
        evidencia: f.texto,
        porQue: "",
        oportunidad: "",
        accion: "",
        quien: "",
        esfuerzo: "bajo",
        noSignifica: "",
        categoria: "Fortaleza",
        certeza: f.clave === "medicion" ? "Inferido" : "Medido",
      },
      evidencia: { conSitio },
    });
  }

  const peso = { alta: 0, media: 1, baja: 2 };
  return out.sort((a, b) => (a.tipo === b.tipo ? peso[a.prioridad ?? "baja"] - peso[b.prioridad ?? "baja"] : a.tipo === "oportunidad" ? -1 : 1));
}

// Plazo del plan: esfuerzo bajo → esta semana; lo que hace tu empresa con más esfuerzo → proyecto.
export function plazo(p: Hallazgo["partes"]): "Esta semana" | "Este mes" | "Proyecto" {
  if (p.esfuerzo === "proyecto" || (p.quien.startsWith(MARCA.empresa) && p.esfuerzo !== "bajo")) return "Proyecto";
  return p.esfuerzo === "bajo" ? "Esta semana" : "Este mes";
}
