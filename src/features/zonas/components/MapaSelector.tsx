"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as MapaMaplibre, Marker } from "maplibre-gl";
import { crearContadorTiles } from "@/features/mapa/contador";

export type Caja = { minLat: number; minLng: number; maxLat: number; maxLng: number };
export type Vista = { lat: number; lng: number; caja: Caja; zoom: number };

// Mapa de trabajo de "Nuevo diagnóstico": se mueve a cualquier lugar del mundo, informa su centro y su
// recuadro (para buscar cerca y para cargar la zona), marca candidatos y, en modo pin, ubica el negocio.
export function MapaSelector({
  centro,
  llave,
  pausado,
  marcas = [],
  pin,
  modoPin = false,
  alMover,
  alPonerPin,
}: {
  centro: { lat: number; lng: number; zoom?: number };
  llave: string | null;
  pausado: boolean;
  marcas?: { id: string; lat: number; lng: number; activa?: boolean }[];
  pin?: { lat: number; lng: number } | null;
  modoPin?: boolean;
  alMover: (v: Vista) => void;
  alPonerPin?: (p: { lat: number; lng: number }) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaMaplibre | null>(null);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const puestos = useRef<Marker[]>([]);
  const pinMarca = useRef<Marker | null>(null);
  const [listo, setListo] = useState(false);
  const [enPausa, setEnPausa] = useState(pausado);
  const alMoverRef = useRef(alMover);
  const alPinRef = useRef(alPonerPin);
  const modoPinRef = useRef(modoPin);
  alMoverRef.current = alMover;
  alPinRef.current = alPonerPin;
  modoPinRef.current = modoPin;

  useEffect(() => {
    if (enPausa || !caja.current) return;
    let cancelado = false;
    const contador = crearContadorTiles({ llave, alPausar: () => setEnPausa(true) });
    (async () => {
      const maplibre = await import("maplibre-gl");
      if (cancelado || !caja.current) return;
      maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      lib.current = maplibre;
      const m = new maplibre.Map({
        container: caja.current,
        style: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
        center: [centro.lng, centro.lat],
        zoom: centro.zoom ?? 12.5,
        attributionControl: { compact: true },
        transformRequest: (url, tipo) => contador.transformRequest(url, tipo),
      });
      mapa.current = m;
      m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      const informar = () => {
        const b = m.getBounds();
        const c = m.getCenter();
        alMoverRef.current({ lat: c.lat, lng: c.lng, zoom: m.getZoom(), caja: { minLat: b.getSouth(), minLng: b.getWest(), maxLat: b.getNorth(), maxLng: b.getEast() } });
      };
      m.on("load", () => {
        setListo(true);
        informar();
      });
      m.on("moveend", informar);
      m.on("click", (e) => {
        if (modoPinRef.current) alPinRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      });
    })();
    return () => {
      cancelado = true;
      contador.detener();
      mapa.current?.remove();
      mapa.current = null;
      setListo(false);
    };
    // El mapa se crea una vez; el centro solo mueve la cámara (efecto de abajo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enPausa]);

  // Recentrar cuando cambia el centro pedido (p. ej. "usar mi ubicación").
  useEffect(() => {
    if (!listo || !mapa.current) return;
    mapa.current.jumpTo({ center: [centro.lng, centro.lat], zoom: centro.zoom ?? mapa.current.getZoom() });
  }, [centro.lat, centro.lng, centro.zoom, listo]);

  // Marcas de candidatos.
  useEffect(() => {
    const m = mapa.current;
    const maplibre = lib.current;
    if (!listo || !m || !maplibre) return;
    for (const p of puestos.current) p.remove();
    puestos.current = marcas.map((x) => {
      const el = document.createElement("div");
      el.className = `marca${x.activa ? " marca--mio" : ""}`;
      el.innerHTML = '<i class="marca__punto"></i>';
      return new maplibre.Marker({ element: el }).setLngLat([x.lng, x.lat]).addTo(m);
    });
  }, [marcas, listo]);

  // Pin del negocio capturado a mano.
  useEffect(() => {
    const m = mapa.current;
    const maplibre = lib.current;
    if (!listo || !m || !maplibre) return;
    pinMarca.current?.remove();
    pinMarca.current = null;
    if (pin) {
      const el = document.createElement("div");
      el.className = "marca marca--mio";
      el.innerHTML = '<div class="rotulo rotulo--mio">Su negocio<small>aquí</small></div><i class="marca__palo"></i><i class="marca__punto"></i>';
      pinMarca.current = new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([pin.lng, pin.lat]).addTo(m);
    }
    m.getCanvas().style.cursor = modoPin ? "crosshair" : "";
  }, [pin, modoPin, listo]);

  if (enPausa) return <div className="mapa-pausa">Mapa en pausa este mes (presupuesto de tiles). La búsqueda sigue funcionando.</div>;
  return <div ref={caja} style={{ position: "absolute", inset: 0 }} role="application" aria-label="Mapa para elegir la zona y ubicar el negocio" />;
}
