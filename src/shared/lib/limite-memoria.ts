// Límite de usos por clave (p. ej. una IP) dentro de una ventana de tiempo, en la memoria de esta
// instancia. No se comparte entre instancias de Vercel ni sobrevive a un arranque en frío: es un
// freno barato contra ráfagas, no un tope exacto. Guarda como máximo `maxClaves` claves (las más
// viejas salen primero) para no crecer sin fin.
export function crearLimite({ maximo, ventanaMs, maxClaves = 5_000 }: { maximo: number; ventanaMs: number; maxClaves?: number }) {
  const usos = new Map<string, number[]>();
  return function permitir(clave: string, ahora = Date.now()): boolean {
    const recientes = (usos.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
    const cabe = recientes.length < maximo;
    if (cabe) recientes.push(ahora);
    usos.delete(clave);
    usos.set(clave, recientes);
    if (usos.size > maxClaves) usos.delete(usos.keys().next().value as string);
    return cabe;
  };
}
