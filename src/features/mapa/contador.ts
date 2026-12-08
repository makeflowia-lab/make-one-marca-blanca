"use client";

import type { EstadoMapa } from "./limites";
import { esDominioMapas } from "@/config/marca";

// Contador de tiles de CARTO para el mapa (MapLibre). Se conecta con `transformRequest`, que MapLibre
// llama antes de cada petición: aquí se cuentan los tiles, se agrega la llave (solo en tu dominio de mapas,
// el único autorizado en CARTO; en otro dominio la rechazaría) y cada 10 s se reporta el lote
// a /api/mapa/uso. Al cerrar la página, lo pendiente sale con sendBeacon. Si el servidor responde
// "pausa", se avisa al mapa.
export function crearContadorTiles(opciones: { llave: string | null; alPausar: () => void }) {
  let pendientes = 0;
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  const autorizado = esDominioMapas(host);
  const llave = autorizado ? opciones.llave : null;

  async function enviar() {
    if (pendientes === 0) return;
    const tiles = pendientes;
    pendientes = 0;
    try {
      const res = await fetch("/api/mapa/uso", { method: "POST", body: JSON.stringify({ tiles }), keepalive: true });
      const estado = (await res.json()) as { estado?: EstadoMapa };
      if (estado.estado === "pausa") opciones.alPausar();
    } catch {
      pendientes += tiles; // se reintenta en el siguiente lote
    }
  }

  function alSalir() {
    if (pendientes > 0) navigator.sendBeacon("/api/mapa/uso", JSON.stringify({ tiles: pendientes }));
    pendientes = 0;
  }

  const intervalo = setInterval(enviar, 10_000);
  window.addEventListener("pagehide", alSalir);

  return {
    transformRequest(url: string, tipo?: string) {
      if (!url.includes("cartocdn.com")) return { url };
      if (tipo === "Tile") pendientes += 1;
      if (!llave) return { url };
      const u = new URL(url);
      u.searchParams.set("key", llave);
      return { url: u.toString() };
    },
    detener() {
      clearInterval(intervalo);
      window.removeEventListener("pagehide", alSalir);
      alSalir();
    },
  };
}
