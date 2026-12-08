// Freno del mapa de CARTO. CARTO no ofrece un tope automático: arriba de 1 millón de tiles al mes
// (uso comercial, sumando todas las llaves de la cuenta, incluida la de onemillion) puede frenar o
// bloquear sin aviso. Make One lleva su propia cuenta y se detiene antes.
//
// - El presupuesto es de Make One, no de la cuenta: se deja margen para los otros proyectos.
// - El conteo sobreestima (cuenta también tiles que el navegador ya tenía guardados), así que el
//   freno salta antes de lo necesario, nunca después.
// - El mes es UTC, igual que el contador de CARTO.

export const CARTO_TOPE_CUENTA = 1_000_000;
export const PRESUPUESTO_MINIMO = 10_000;
// Nunca más del 90 % del tope de la cuenta: el resto queda para otros proyectos y para el desfase.
export const PRESUPUESTO_MAXIMO = 900_000;
export const AVISO_DESDE = 0.7;

export type EstadoMapa = "normal" | "aviso" | "pausa";

export function clasificar(usados: number, presupuesto: number): EstadoMapa {
  if (usados >= presupuesto) return "pausa";
  if (usados >= presupuesto * AVISO_DESDE) return "aviso";
  return "normal";
}
