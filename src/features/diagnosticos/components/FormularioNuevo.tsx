"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { buscarNegocio, type Candidato } from "@/features/datos-abiertos/busqueda";
import { estadoZona } from "@/features/zonas/acciones";
import { MapaSelector, type Vista } from "@/features/zonas/components/MapaSelector";
import { FAMILIAS, familia as familiaDeClave } from "@/features/giros/familias";
import { crearDiagnostico, type EstadoNuevo } from "../acciones";
import { SitioCandidato } from "./SitioCandidato";
import { MARCA } from "@/config/marca";

// Si el navegador no comparte la ubicación, se empieza en el centro de src/config/marca.ts.
const INICIO = MARCA.centroMapa;

// "Nuevo diagnóstico" del prototipo, con alcance mundial: el mapa arranca en la ubicación del operador,
// la búsqueda ordena por cercanía a lo que se ve, y una zona sin datos se carga desde Overture.
export function FormularioNuevo({ panel, llave, pausado }: { panel: React.ReactNode; llave: string | null; pausado: boolean }) {
  const [centro, setCentro] = useState<{ lat: number; lng: number; zoom: number }>(INICIO);
  const vista = useRef<Vista | null>(null);
  const [zonas, setZonas] = useState<{ fuente: string; nombre: string; edicion: string }[] | null>(null);
  const [texto, setTexto] = useState("");
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(null);
  const [indice, setIndice] = useState(0);
  const [buscando, iniciarBusqueda] = useTransition();
  const [cargandoZona, setCargandoZona] = useState(false);
  const [avisoZona, setAvisoZona] = useState<string | null>(null);
  const [giro, setGiro] = useState("");
  const [giroOtro, setGiroOtro] = useState("");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [modoPin, setModoPin] = useState(false);
  const [extras, setExtras] = useState<string[]>([]);
  const [elegida, setElegida] = useState("");
  const [agregando, setAgregando] = useState(false);
  const [estado, accion, creando] = useActionState<EstadoNuevo, FormData>(crearDiagnostico, null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const actual = candidatos && indice < candidatos.length ? candidatos[indice] : null;
  const sinResultados = candidatos !== null && !actual;
  const busquedas = useMemo(() => {
    const base = actual ? actual.busquedas : (familiaDeClave(giro)?.busquedas ?? (giroOtro ? [giroOtro.toLowerCase()] : []));
    return [...new Set([...base, ...extras])];
  }, [actual, giro, giroOtro, extras]);
  const busquedaFinal = busquedas.includes(elegida) ? elegida : (busquedas[0] ?? "");

  // Ubicación del navegador: el punto de partida del mapa y de la búsqueda.
  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => setCentro({ lat: p.coords.latitude, lng: p.coords.longitude, zoom: 13 }),
      () => {},
      { timeout: 8000, maximumAge: 600_000 },
    );
  }, []);

  const alMover = useCallback((v: Vista) => {
    vista.current = v;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(async () => setZonas(await estadoZona(v.lat, v.lng)), 500);
  }, []);

  // Carga desde Overture Maps los negocios de ~27 km alrededor de un punto (cualquier país).
  async function cargarZonaEn(lat: number, lng: number, nombre: string): Promise<boolean> {
    const medio = 0.12; // ~27 km por lado: una ciudad
    setCargandoZona(true);
    setAvisoZona(`Cargando los negocios de ${nombre} desde Overture Maps; puede tardar uno o dos minutos…`);
    const res = await fetch("/api/zonas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minLat: lat - medio, maxLat: lat + medio, minLng: lng - medio, maxLng: lng + medio, nombre }),
    });
    const r = (await res.json().catch(() => ({}))) as { lugares?: number; edicion?: string; error?: string };
    setCargandoZona(false);
    setAvisoZona(res.ok ? `${nombre}: ${r.lugares?.toLocaleString("es-MX")} negocios cargados (Overture ${r.edicion}).` : (r.error ?? "No se pudo cargar la zona."));
    setZonas(await estadoZona(lat, lng));
    return res.ok;
  }

  // Búsqueda global: si la zona todavía no tiene datos, se cargan y se repite la búsqueda.
  function buscar(e?: React.FormEvent) {
    e?.preventDefault();
    if (texto.trim().length < 3) return;
    const v = vista.current ?? { lat: centro.lat, lng: centro.lng };
    iniciarBusqueda(async () => {
      let r = await buscarNegocio(texto, { lat: v.lat, lng: v.lng });
      setZonas(r.zonas);
      if (r.centro.nombre) setCentro({ lat: r.centro.lat, lng: r.centro.lng, zoom: 12.5 });
      if (!r.cubierta && Number.isFinite(r.centro.lat)) {
        const nombre = r.centro.nombre ?? texto.split(",")[1]?.trim() ?? "esta zona";
        if (await cargarZonaEn(r.centro.lat, r.centro.lng, nombre || "esta zona")) {
          r = await buscarNegocio(texto.split(",")[0], { lat: r.centro.lat, lng: r.centro.lng });
        }
      }
      setCandidatos(r.candidatos);
      setIndice(0);
    });
  }

  function cargarZona() {
    const v = vista.current;
    if (v) void cargarZonaEn(v.lat, v.lng, `Zona ${v.lat.toFixed(3)}, ${v.lng.toFixed(3)}`);
  }

  const conOverture = zonas?.some((z) => z.fuente === "overture");
  const marcas = (candidatos ?? []).map((c, i) => ({ id: c.id, lat: c.lat, lng: c.lng, activa: i === indice }));

  return (
    <div className="grid2">
      <div style={{ display: "grid", gap: 16 }}>
        <form className="field" onSubmit={buscar}>
          <label htmlFor="f-negocio">Nombre y ciudad</label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input
              className="input"
              id="f-negocio"
              type="text"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={MARCA.ejemploNegocio}
              autoComplete="off"
            />
            <button className="btn" type="submit" disabled={buscando || texto.trim().length < 3}>
              {buscando ? (cargandoZona ? "Cargando zona…" : "Buscando…") : "Buscar"}
            </button>
          </div>
        </form>

        <div style={{ display: "grid", gap: 6 }}>
          <div className="stage stage--mapa" style={{ aspectRatio: "16 / 7" }}>
            <MapaSelector
              centro={actual ? { lat: actual.lat, lng: actual.lng, zoom: 15 } : centro}
              llave={llave}
              pausado={pausado}
              marcas={marcas}
              pin={pin}
              modoPin={modoPin}
              alMover={alMover}
              alPonerPin={(p) => {
                setPin(p);
                setModoPin(false);
              }}
            />
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted">
              {zonas === null
                ? "Revisando los datos de esta zona…"
                : zonas.length
                  ? `Datos de esta zona: ${[...new Set(zonas.map((z) => z.edicion))].join(" · ")}`
                  : "Esta zona todavía no tiene datos."}
            </span>
            <span className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn"
                style={{ minHeight: 32, fontSize: 13.5 }}
                onClick={() =>
                  navigator.geolocation?.getCurrentPosition((p) => setCentro({ lat: p.coords.latitude, lng: p.coords.longitude, zoom: 13 }))
                }
              >
                Mi ubicación
              </button>
              {zonas !== null && !conOverture ? (
                <button type="button" className="btn btn--primary" style={{ minHeight: 32, fontSize: 13.5 }} onClick={cargarZona} disabled={cargandoZona}>
                  {cargandoZona ? "Cargando zona…" : "Cargar negocios de esta zona"}
                </button>
              ) : null}
            </span>
          </div>
          {avisoZona ? <p className="muted">{avisoZona}</p> : null}
        </div>

        <form action={accion} style={{ display: "grid", gap: 16 }}>
          <input type="hidden" name="busqueda" value={busquedaFinal} />
          <input type="hidden" name="radio" value="3000" />

          {actual ? (
            <div className="confirm" aria-labelledby="h-confirm">
              <input type="hidden" name="lugarId" value={actual.id} />
              <div className="spread">
                <h3 id="h-confirm">¿Es este negocio?</h3>
                <span className="muted">
                  {actual.fuente}
                  {actual.distanciaKm !== null ? ` · a ${actual.distanciaKm} km` : ""}
                </span>
              </div>
              <dl>
                <div>
                  <dt>Nombre</dt>
                  <dd>{actual.nombre}</dd>
                </div>
                <div>
                  <dt>Dirección</dt>
                  <dd>{[actual.direccion, actual.municipio].filter(Boolean).join(", ") || "Sin dirección en esta fuente"}</dd>
                </div>
                <div>
                  <dt>Giro</dt>
                  <dd>{actual.giro || "Sin giro en esta fuente"}</dd>
                </div>
                <div>
                  <dt>Sitio web</dt>
                  <SitioCandidato key={actual.id} registrado={actual.sitioWeb} />
                </div>
              </dl>
              <div className="row">
                <button className="btn btn--primary" type="submit" disabled={creando}>
                  {creando ? "Creando…" : "Sí, es este"}
                </button>
                <button className="btn" type="button" onClick={() => setIndice(indice + 1)}>
                  No, buscar otro
                </button>
                {candidatos && candidatos.length > 1 ? (
                  <span className="muted">
                    {indice + 1} de {candidatos.length}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {sinResultados ? (
            <div className="confirm" style={{ borderColor: "var(--line)" }}>
              <div className="spread">
                <h3>{candidatos?.length ? "No era ninguno de esos" : "No aparece en los datos de esta zona"}</h3>
                <span className="muted">Captura a mano</span>
              </div>
              {!conOverture && zonas !== null ? <p className="muted">Si la zona no tiene datos, cárgala desde el mapa y vuelve a buscar.</p> : null}
              <div className="field">
                <label htmlFor="f-nombre">Nombre del negocio</label>
                <input className="input" id="f-nombre" name="nombre" defaultValue={texto.split(",")[0]?.trim()} required minLength={2} />
              </div>
              <div className="field">
                <label htmlFor="f-giro">Giro</label>
                <select id="f-giro" name="giro" className="input" value={giro} onChange={(e) => setGiro(e.target.value)} required>
                  <option value="" disabled>
                    Elige el giro
                  </option>
                  {FAMILIAS.map((f) => (
                    <option key={f.clave} value={f.clave}>
                      {f.singular[0].toUpperCase() + f.singular.slice(1)}
                    </option>
                  ))}
                  <option value="otro">Otro giro…</option>
                </select>
                {giro === "otro" ? (
                  <input name="giroOtro" className="input" placeholder="p. ej. tienda de bicicletas" value={giroOtro} onChange={(e) => setGiroOtro(e.target.value)} required />
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="f-ciudad">Ciudad</label>
                <input className="input" id="f-ciudad" name="ciudad" defaultValue={texto.split(",")[1]?.trim() || ""} />
              </div>
              <div className="field">
                <label htmlFor="f-sitio">Sitio web</label>
                <input className="input input--mono" id="f-sitio" name="sitioWeb" placeholder="negocio.com · vacío si no tiene" />
              </div>
              <div className="field">
                <label>Ubicación</label>
                <div className="row">
                  <button type="button" className={`btn${modoPin ? " btn--primary" : ""}`} style={{ minHeight: 34, fontSize: 13.5 }} onClick={() => setModoPin(!modoPin)}>
                    {modoPin ? "Toca el mapa donde está el negocio" : pin ? "Mover el punto" : "Marcar en el mapa"}
                  </button>
                  <span className="muted">{pin ? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : "Sin ubicación no se puede armar el grupo de comparación."}</span>
                </div>
                {pin ? (
                  <>
                    <input type="hidden" name="lat" value={pin.lat} />
                    <input type="hidden" name="lng" value={pin.lng} />
                  </>
                ) : null}
              </div>
              <div className="row">
                <button className="btn btn--primary" type="submit" disabled={creando}>
                  {creando ? "Creando…" : "Crear con estos datos"}
                </button>
                {candidatos && candidatos.length ? (
                  <button className="btn" type="button" onClick={() => setIndice(0)}>
                    Volver a los resultados
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="field">
            <label>Búsqueda del cliente</label>
            <div className="row">
              {busquedas.map((b) => (
                <button key={b} type="button" className={`chip ${b === busquedaFinal ? "chip--solid" : ""}`} onClick={() => setElegida(b)} aria-pressed={b === busquedaFinal}>
                  {b}
                </button>
              ))}
              {agregando ? (
                <input
                  className="input"
                  autoFocus
                  style={{ minHeight: 28, width: 180 }}
                  placeholder="p. ej. urgencias"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const v = e.currentTarget.value.trim().toLowerCase();
                      if (v.length >= 3) {
                        setExtras([...extras, v]);
                        setElegida(v);
                      }
                      setAgregando(false);
                    }
                    if (e.key === "Escape") setAgregando(false);
                  }}
                  onBlur={() => setAgregando(false)}
                />
              ) : (
                <button type="button" className="chip" onClick={() => setAgregando(true)}>
                  + agregar
                </button>
              )}
            </div>
            <p className="muted">Se propone desde el giro del negocio. El grupo de comparación sale de los negocios de su mismo giro, con un radio de 3 km.</p>
          </div>

          {estado?.error ? (
            <p role="alert" className="aviso-error">
              {estado.error}
            </p>
          ) : null}
        </form>
      </div>
      {panel}
    </div>
  );
}
