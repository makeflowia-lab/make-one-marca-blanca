"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapaMaplibre, Marker, Popup, StyleSpecification } from "maplibre-gl";
import { crearContadorTiles } from "../contador";

// Mapa "ojo de dios": CARTO (OpenStreetMap) con MapLibre, edificios en 2.5D (en Tuxtla no hay alturas
// reales: se extruyen parejos a 5 m), el negocio y su grupo rotulados como en el prototipo, y el anillo
// del radio. Cada tile pasa por el contador del freno; si el mes está en pausa, el mapa no se carga.

// enlace: acción en la etiqueta (p. ej. "Analizar este negocio"); la recibe alEnlace con su id.
export type Punto = { clave: string; nombre: string; detalle: string; lat: number; lng: number; mio?: boolean; enlace?: { texto: string; id: string } };
// encuadrarRadio: el zoom se calcula para que el anillo quepa entero en el escenario, mida lo que mida
// (true = el radio del análisis; un número = ese radio en metros).
export type Camara = { lat: number; lng: number; zoom: number; pitch: number; bearing: number; duracion?: number; encuadrarRadio?: boolean | number };

// Entorno de Mi ubicación: puntos del giro coloreados por anillo, anillos de distancia y negocios
// resaltados con color y radio propios.
export type PuntoEntorno = { id: string; nombre: string; detalle: string; lat: number; lng: number; distanciaM: number };
// Negocio señalado al pasar el cursor por la lista o por su punto: anillo y nombre en el mapa.
export type Senalado = { lat: number; lng: number; texto: string };
export type Resaltado = { id: string; numero: number; nombre: string; detalle: string; lat: number; lng: number; color: string; verRadio: boolean; enlace?: { texto: string; id: string } };

// Tonos por anillo (0–3, 3–6, 6–9, 9–12 km): un solo tono de cerca (oscuro) a lejos (claro), validado
// como escala ordenada sobre el fondo del mapa. Los colores vivos quedan para los resaltados.
export const TONOS_ANILLO = ["#2f3332", "#555a58", "#787d7b", "#9ba09e"];
const tonoPorDistancia = ["step", ["get", "d"], TONOS_ANILLO[0], 3000, TONOS_ANILLO[1], 6000, TONOS_ANILLO[2], 9000, TONOS_ANILLO[3]];
const vacio = { type: "FeatureCollection" as const, features: [] };

const ESTILOS = {
  claro: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  oscuro: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

function anillo(lat: number, lng: number, radioM: number) {
  const pasos = 96;
  const coords: [number, number][] = [];
  for (let i = 0; i <= pasos; i++) {
    const a = (i / pasos) * 2 * Math.PI;
    const dLat = (radioM / 111_320) * Math.cos(a);
    const dLng = (radioM / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(a);
    coords.push([lng + dLng, lat + dLat]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [coords] } };
}

function etiqueta(
  p: { nombre: string; detalle: string; enlace?: { texto: string; id: string } },
  clase: string,
  alEnlace: (id: string) => void,
  numero?: number,
  color?: string,
  ficha?: string,
) {
  const el = document.createElement("div");
  el.className = "marca";
  // De lejos (mapa compacto) se ve solo la ficha; al tocarla se abre la etiqueta completa.
  if (ficha) {
    const f = document.createElement("span");
    f.className = "marca__ficha";
    f.textContent = ficha;
    if (color) {
      f.style.background = color;
      f.style.borderColor = color;
      f.style.color = "#ffffff";
    }
    el.appendChild(f);
    el.addEventListener("click", () => el.classList.toggle("abierta"));
  }
  const rotulo = document.createElement("div");
  rotulo.className = clase;
  if (color) rotulo.style.boxShadow = `inset 3px 0 0 ${color}`;
  rotulo.append(numero ? `${numero} · ${p.nombre}` : p.nombre);
  const sub = document.createElement("small");
  sub.textContent = p.detalle;
  rotulo.appendChild(sub);
  if (p.enlace) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rotulo__accion";
    b.textContent = p.enlace.texto;
    const id = p.enlace.id;
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      alEnlace(id);
    });
    rotulo.appendChild(b);
  }
  const palo = document.createElement("i");
  palo.className = "marca__palo";
  const punto = document.createElement("i");
  punto.className = "marca__punto";
  if (color) {
    palo.style.background = color;
    punto.style.borderColor = color;
  }
  el.append(rotulo, palo, punto);
  return el;
}

// Zoom en que un anillo de radioM cabe en la caja del mapa (MapLibre usa teselas de 512 px).
function zoomParaRadio(caja: HTMLElement, lat: number, radioM: number) {
  const diametroPx = Math.min(caja.clientHeight * 0.92, caja.clientWidth * 0.8);
  return Math.log2((78271.5 * Math.cos((lat * Math.PI) / 180) * diametroPx) / (2 * radioM));
}

export function MapaZona({
  puntos,
  radioM,
  estilo = "claro",
  llave,
  pausado,
  camara,
  verGrupo = true,
  verRadio = true,
  interactivo = true,
  enfoque = null,
  entorno = [],
  anillosKm = [],
  resaltados = [],
  alTocarPunto,
  alEnlace,
  compacto = false,
  senalado = null,
  alSenalar,
}: {
  puntos: Punto[];
  radioM: number;
  estilo?: "claro" | "oscuro";
  llave: string | null;
  pausado: boolean;
  camara: Camara;
  verGrupo?: boolean;
  verRadio?: boolean;
  interactivo?: boolean;
  // Clave del punto cuyo rótulo se muestra; los demás quedan como puntos. null = todos los rótulos.
  enfoque?: string | null;
  entorno?: PuntoEntorno[];
  anillosKm?: number[];
  resaltados?: Resaltado[];
  alTocarPunto?: (id: string) => void;
  alEnlace?: (id: string) => void;
  // De lejos (6 km o más) las etiquetas del grupo y de los resaltados se reducen a su letra o número.
  compacto?: boolean;
  senalado?: Senalado | null;
  // Pasar el cursor por un punto lo señala (id) y salir lo quita (null); así la lista lo sigue.
  alSenalar?: (id: string | null) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaMaplibre | null>(null);
  const marcas = useRef<{ punto: Punto; marker: Marker }[]>([]);
  const marcasResaltadas = useRef(new Map<string, Marker>());
  const marcasAnillos = useRef<Marker[]>([]);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  // Las funciones cambian en cada render; los eventos del mapa leen siempre la última.
  const alTocarRef = useRef(alTocarPunto);
  const alEnlaceRef = useRef(alEnlace);
  const alSenalarRef = useRef(alSenalar);
  const avisoSenalado = useRef<Popup | null>(null);
  useEffect(() => {
    alTocarRef.current = alTocarPunto;
    alEnlaceRef.current = alEnlace;
    alSenalarRef.current = alSenalar;
  });
  const [enPausa, setEnPausa] = useState(pausado);
  const [listo, setListo] = useState(false);
  const mio = puntos.find((p) => p.mio);

  useEffect(() => {
    if (enPausa || !caja.current || !mio) return;
    let cancelado = false;
    const contador = crearContadorTiles({ llave, alPausar: () => setEnPausa(true) });
    (async () => {
      const maplibre = await import("maplibre-gl");
      if (cancelado || !caja.current) return;
      lib.current = maplibre;
      maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const m = new maplibre.Map({
        container: caja.current,
        style: ESTILOS[estilo],
        center: [camara.lng, camara.lat],
        zoom: camara.zoom,
        pitch: camara.pitch,
        bearing: camara.bearing,
        maxPitch: 60,
        attributionControl: { compact: true },
        interactive: interactivo,
        fadeDuration: reducido ? 0 : 300,
        transformRequest: (url, tipo) => contador.transformRequest(url, tipo),
      });
      mapa.current = m;
      if (interactivo) m.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "top-right");

      m.on("load", () => {
        const estiloActual = m.getStyle() as StyleSpecification;
        const primeraEtiqueta = estiloActual.layers.find((l) => l.type === "symbol")?.id;
        const fuente = Object.keys(estiloActual.sources)[0];
        m.addLayer(
          {
            id: "edificios-3d",
            type: "fill-extrusion",
            source: fuente,
            "source-layer": "building",
            minzoom: 13.5,
            paint: {
              "fill-extrusion-color": estilo === "oscuro" ? "#262d2b" : "#d6dad8",
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 5],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-opacity": 0.85,
            },
          },
          primeraEtiqueta,
        );
        m.addSource("radio", { type: "geojson", data: anillo(mio.lat, mio.lng, radioM) });
        m.addLayer({ id: "radio-fondo", type: "fill", source: "radio", paint: { "fill-color": "#1f6f6a", "fill-opacity": estilo === "oscuro" ? 0.1 : 0.06 } }, primeraEtiqueta);
        m.addLayer({
          id: "radio-borde",
          type: "line",
          source: "radio",
          paint: { "line-color": estilo === "oscuro" ? "#7db4ad" : "#1f6f6a", "line-width": 1.5, "line-dasharray": [3, 3] },
        });
        // Entorno: anillos de distancia, radios de los resaltados y puntos del giro por anillo.
        m.addSource("anillos", { type: "geojson", data: vacio });
        m.addLayer({ id: "anillos-borde", type: "line", source: "anillos", paint: { "line-color": "#787d7b", "line-width": 1, "line-dasharray": [2, 3] } });
        m.addSource("radios-resaltados", { type: "geojson", data: vacio });
        m.addLayer({ id: "radios-resaltados-fondo", type: "fill", source: "radios-resaltados", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.07 } }, primeraEtiqueta);
        m.addLayer({ id: "radios-resaltados-borde", type: "line", source: "radios-resaltados", paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [4, 2] } });
        m.addSource("entorno", { type: "geojson", data: vacio });
        m.addLayer({
          id: "entorno-puntos",
          type: "circle",
          source: "entorno",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 13, 4, 15, 5],
            "circle-color": tonoPorDistancia as unknown as string,
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 1.5,
          },
        });
        m.addSource("senalado", { type: "geojson", data: vacio });
        m.addLayer({
          id: "senalado-anillo",
          type: "circle",
          source: "senalado",
          paint: { "circle-radius": 11, "circle-opacity": 0, "circle-stroke-color": "#1f6f6a", "circle-stroke-width": 2.5 },
        });
        m.on("mouseenter", "entorno-puntos", (e) => {
          m.getCanvas().style.cursor = alTocarRef.current ? "pointer" : "";
          const id = e.features?.[0]?.properties.id;
          if (typeof id === "string") alSenalarRef.current?.(id);
        });
        m.on("mouseleave", "entorno-puntos", () => {
          m.getCanvas().style.cursor = "";
          alSenalarRef.current?.(null);
        });
        m.on("click", "entorno-puntos", (e) => {
          const id = e.features?.[0]?.properties.id;
          if (typeof id === "string") alTocarRef.current?.(id);
        });
        marcas.current = puntos.map((p) => {
          const clase = `rotulo${p.mio ? " rotulo--mio" : ""}${estilo === "oscuro" ? " rotulo--oscuro" : ""}`;
          const el = etiqueta({ ...p, detalle: p.mio ? p.detalle : `${p.clave} · ${p.detalle}` }, clase, (id) => alEnlaceRef.current?.(id), undefined, undefined, p.mio ? undefined : p.clave);
          if (p.mio) el.classList.add("marca--mio");
          return { punto: p, marker: new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m) };
        });
        setListo(true);
      });
    })();
    return () => {
      cancelado = true;
      contador.detener();
      mapa.current?.remove();
      mapa.current = null;
      marcas.current = [];
      marcasResaltadas.current.clear();
      marcasAnillos.current = [];
      avisoSenalado.current = null;
      setListo(false);
    };
    // El mapa se crea una vez por estilo; cámara y capas se actualizan en los efectos de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enPausa, estilo]);

  // Capas: grupo de comparación y radio.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    for (const { punto, marker } of marcas.current) {
      const el = marker.getElement();
      el.style.display = punto.mio || verGrupo ? "" : "none";
      const rotulo = el.querySelector<HTMLElement>(".rotulo");
      if (rotulo) rotulo.style.visibility = enfoque === null || enfoque === punto.clave ? "visible" : "hidden";
      el.style.zIndex = enfoque === punto.clave ? "2" : "";
    }
    for (const id of ["radio-fondo", "radio-borde"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", verRadio ? "visible" : "none");
  }, [verGrupo, verRadio, enfoque, listo]);

  // Entorno: puntos del giro (los resaltados van con etiqueta, no como punto).
  const clavesEntorno = entorno.map((p) => p.id).join("|");
  const clavesResaltados = resaltados.map((r) => `${r.id}:${r.color}:${r.verRadio}:${r.enlace?.texto ?? ""}`).join("|");
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    const fuera = new Set(resaltados.map((r) => r.id));
    (m.getSource("entorno") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: entorno
        .filter((p) => !fuera.has(p.id))
        .map((p) => ({ type: "Feature", properties: { id: p.id, nombre: p.nombre, detalle: p.detalle, d: p.distanciaM }, geometry: { type: "Point", coordinates: [p.lng, p.lat] } })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavesEntorno, clavesResaltados, listo]);

  // Anillos de distancia con su rótulo de km en el borde norte.
  const clavesAnillos = anillosKm.join("|");
  useEffect(() => {
    const m = mapa.current;
    const maplibre = lib.current;
    if (!m || !listo || !mio || !maplibre) return;
    (m.getSource("anillos") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: anillosKm.map((km) => anillo(mio.lat, mio.lng, km * 1000)) });
    for (const mk of marcasAnillos.current) mk.remove();
    marcasAnillos.current = anillosKm.map((km) => {
      const el = document.createElement("div");
      el.className = "rotulo-km";
      el.textContent = `${km} km`;
      return new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([mio.lng, mio.lat + (km * 1000) / 111_320]).addTo(m);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavesAnillos, listo]);

  // Resaltados: etiqueta con su número y color; su radio propio se prende y se apaga.
  useEffect(() => {
    const m = mapa.current;
    const maplibre = lib.current;
    if (!m || !listo || !maplibre) return;
    for (const mk of marcasResaltadas.current.values()) mk.remove();
    marcasResaltadas.current.clear();
    for (const r of resaltados) {
      const el = etiqueta(r, "rotulo rotulo--resaltado", (id) => alEnlaceRef.current?.(id), r.numero, r.color, String(r.numero));
      el.style.zIndex = "3";
      marcasResaltadas.current.set(r.id, new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([r.lng, r.lat]).addTo(m));
    }
    (m.getSource("radios-resaltados") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: resaltados.filter((r) => r.verRadio).map((r) => ({ ...anillo(r.lat, r.lng, radioM), properties: { color: r.color } })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavesResaltados, radioM, listo]);

  // Señalado: anillo verde y su nombre sobre el punto.
  useEffect(() => {
    const m = mapa.current;
    const maplibre = lib.current;
    if (!m || !listo || !maplibre) return;
    avisoSenalado.current?.remove();
    avisoSenalado.current = null;
    (m.getSource("senalado") as GeoJSONSource | undefined)?.setData(
      senalado ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [senalado.lng, senalado.lat] } }] } : vacio,
    );
    if (senalado) {
      avisoSenalado.current = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "aviso-punto" })
        .setLngLat([senalado.lng, senalado.lat])
        .setText(senalado.texto)
        .addTo(m);
    }
  }, [senalado?.lat, senalado?.lng, senalado?.texto, listo]);

  // Cámara: vuelo suave entre pasos (salto directo si se pidió menos movimiento).
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    const radioEncuadre = typeof camara.encuadrarRadio === "number" ? camara.encuadrarRadio : radioM;
    const zoom = () => (camara.encuadrarRadio ? zoomParaRadio(m.getContainer(), camara.lat, radioEncuadre) : camara.zoom);
    const destino = { center: [camara.lng, camara.lat] as [number, number], zoom: zoom(), pitch: camara.pitch, bearing: camara.bearing };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) m.jumpTo(destino);
    else m.flyTo({ ...destino, duration: camara.duracion ?? 3000, essential: false });
    if (!camara.encuadrarRadio) return;
    // Si el escenario cambia de tamaño (pantalla completa), el anillo se vuelve a encuadrar.
    const reencuadrar = () => m.jumpTo({ ...destino, zoom: zoom() });
    m.on("resize", reencuadrar);
    return () => {
      m.off("resize", reencuadrar);
    };
  }, [camara.lat, camara.lng, camara.zoom, camara.pitch, camara.bearing, camara.duracion, camara.encuadrarRadio, radioM, listo]);

  if (enPausa) {
    return <div className="mapa-pausa">Mapa en pausa hasta el día 1 (UTC): se llegó al presupuesto de tiles del mes. Se ajusta en Configuración.</div>;
  }
  // La hoja de MapLibre pone position: relative al contenedor; aquí manda la del escenario.
  return (
    <div
      ref={caja}
      className={`mapa${compacto ? " mapa--compacto" : ""}`}
      style={{ position: "absolute", inset: 0 }}
      role="img"
      aria-label="Mapa de la zona con el negocio, su grupo de comparación y el radio"
    />
  );
}
