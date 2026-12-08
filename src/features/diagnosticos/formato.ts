export type EstadoDiagnostico = "borrador" | "en_revision" | "publicado" | "cerrado";

export const ETIQUETA_ESTADO: Record<EstadoDiagnostico, string> = {
  borrador: "Borrador",
  en_revision: "En revisión",
  publicado: "Publicado",
  cerrado: "Cerrado",
};

// Fichas del prototipo: En revisión en ocre, Publicado en acento, el resto neutro.
export const CLASE_ESTADO: Record<EstadoDiagnostico, string> = {
  borrador: "chip",
  en_revision: "chip chip--warn",
  publicado: "chip chip--acc",
  cerrado: "chip",
};

export const folio = (n: number) => `DX-${String(n).padStart(4, "0")}`;

const fechaCorta = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Mexico_City",
});
export const fecha = (d: Date) => fechaCorta.format(d).replace(".", "");

// Columna "Abierto" del prototipo: fecha de la última apertura, "Sin abrir" si se publicó y nadie lo abrió.
export function textoAbierto(estado: EstadoDiagnostico, abierto: Date | null): string {
  if (abierto) return fecha(abierto);
  return estado === "publicado" ? "Sin abrir" : "—";
}

// Columna "Siguiente paso": lo que anotó el operador; si no hay nada, lo que toca según el estado.
export function textoSiguientePaso(estado: EstadoDiagnostico, anotado: string | null, sitioWeb: string | null): string {
  if (anotado) return anotado;
  switch (estado) {
    case "borrador":
      return sitioWeb ? "Correr el análisis" : "Confirmar sitio web";
    case "en_revision":
      return "Aprobar hallazgos";
    case "publicado":
      return "Dar seguimiento";
    case "cerrado":
      return "—";
  }
}
