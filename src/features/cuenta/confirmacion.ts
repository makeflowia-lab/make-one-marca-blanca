// «Eliminar mi cuenta» (regla del dueño, 9-oct-2026): hay que escribir esta palabra para confirmar.
// La revisan la ventana y también el servidor (eliminar.ts), así un envío directo no se la brinca.
export const PALABRA_PARA_ELIMINAR = "ELIMINAR";

export function confirmacionValida(palabra: unknown): boolean {
  return typeof palabra === "string" && palabra.trim().toUpperCase() === PALABRA_PARA_ELIMINAR;
}
