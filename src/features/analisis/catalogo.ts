// Catálogo de reglas para consultorios dentales (docs/Diagnostico-Captacion-Digital.md, "Modelo de
// oportunidades"), sin las que dependían de Google Maps (VIS-01, VIS-02, REP-01, REP-02, IMP-01):
// Make One no usa Google Maps. SIT-01 se agregó para el negocio sin página propia.
export const CATALOGO: { codigo: string; titulo: string; regla: string }[] = [
  { codigo: "CONT-01", titulo: "Teléfono sin enlace para llamar", regla: "El sitio muestra un teléfono sin enlace para llamar" },
  { codigo: "CONT-02", titulo: "Contacto fuera de la primera pantalla", regla: "Ningún botón de WhatsApp, llamada o reserva se ve en la primera pantalla del celular" },
  { codigo: "CONT-03", titulo: "WhatsApp confuso", regla: "WhatsApp sin número visible, o varios números distintos" },
  { codigo: "CONT-04", titulo: "Sin WhatsApp directo", regla: "Sin WhatsApp directo y la mayoría del grupo sí lo tiene" },
  { codigo: "CONT-05", titulo: "Teléfonos que no coinciden", regla: "El teléfono de los datos estructurados no coincide con el de los botones" },
  { codigo: "CONT-06", titulo: "Sin reserva en línea", regla: "Sin reserva en línea y la mayoría del grupo sí la ofrece" },
  { codigo: "IMP-02", titulo: "Carga lenta en celular", regla: "El contenido principal tarda más de 4 s en la prueba móvil" },
  { codigo: "OFE-01", titulo: "Tratamientos sin página propia", regla: "Los tratamientos no tienen página propia y la mayoría del grupo sí" },
  { codigo: "OFE-02", titulo: "Sin precios ni financiamiento", regla: "Sin precios, «desde» ni financiamiento visibles" },
  { codigo: "MED-01", titulo: "Sin medición propia", regla: "No se detecta medición propia, solo la del proveedor o ninguna" },
  { codigo: "SIT-01", titulo: "Sin página propia", regla: "El negocio no tiene página web propia o no se pudo leer" },
  { codigo: "F-CONT-00", titulo: "Formulario de contacto", regla: "Fortaleza: tiene formulario de contacto" },
  { codigo: "F-CONT-01", titulo: "Teléfono clicable", regla: "Fortaleza: el teléfono se puede tocar para llamar" },
  { codigo: "F-CONT-02", titulo: "Contacto a la vista", regla: "Fortaleza: el contacto se ve en la primera pantalla del celular" },
  { codigo: "F-CONT-04", titulo: "WhatsApp directo", regla: "Fortaleza: tiene WhatsApp directo" },
  { codigo: "F-CONT-06", titulo: "Reserva en línea", regla: "Fortaleza: permite agendar en línea" },
  { codigo: "F-OFE-01", titulo: "Tratamientos con página propia", regla: "Fortaleza: explica sus tratamientos en páginas propias" },
  { codigo: "F-OFE-02", titulo: "Precios visibles", regla: "Fortaleza: muestra precios o financiamiento" },
  { codigo: "F-IMP-02", titulo: "Carga rápida", regla: "Fortaleza: carga en 2.5 s o menos en la prueba móvil" },
  { codigo: "F-MED-01", titulo: "Medición propia", regla: "Fortaleza: tiene medición propia" },
];

export const METODO = "v0.2";
