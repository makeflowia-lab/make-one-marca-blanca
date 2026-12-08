"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { MapaZona, TONOS_ANILLO, type Camara, type Punto, type Resaltado } from "@/features/mapa/components/MapaZona";
import { analizarNegocioCercano, cambiarRadioAnalisis } from "@/features/diagnosticos/entorno";

// Datos que llegan del servidor (features/mapa/entorno.ts), ya serializables.
export type NegocioCercano = { id: string; nombre: string; conSitio: boolean; lat: number; lng: number; distanciaM: number; expediente: { id: string; folio: number } | null };
export type LugarDelGrupo = { id: string; nombre: string; lat: number; lng: number; expediente: { id: string; folio: number } | null };

const RADIOS_KM = [3, 6, 9, 12];
// Colores de los resaltados: los cuatro que se distinguen entre sí en el mapa (también con daltonismo),
// validados todos contra todos. El verde petróleo queda para el negocio principal.
const COLORES = ["#2a78d6", "#4a3aa7", "#e87ba4", "#eda100"];
const folioDe = (n: number) => `DX-${String(n).padStart(4, "0")}`;
const distancia = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

// Pestaña "Mi ubicación" (en el prototipo, "Ojo de Dios"): escenario con el mapa, capas y la lista del
// grupo. Al abrir se ve como en el prototipo; explorar a 6, 9 o 12 km muestra todo el giro por anillos,
// y cualquier negocio cercano se puede resaltar o analizar con su propio entorno.
export function OjoDeDios({
  diagnosticoId,
  folio,
  puntos,
  radioM,
  llave,
  pausado,
  conteo,
  fuente,
  plural,
  fuenteConteo,
  entorno,
  recortado,
  grupoLugares,
  analizado,
  editable,
}: {
  diagnosticoId: string;
  folio: string;
  puntos: Punto[];
  radioM: number;
  llave: string | null;
  pausado: boolean;
  conteo: number | null;
  fuente: string;
  plural: string;
  fuenteConteo: string;
  entorno: NegocioCercano[];
  recortado: boolean;
  grupoLugares: LugarDelGrupo[];
  // El análisis de este expediente ya terminó (requisito para analizar a un vecino).
  analizado: boolean;
  // En borrador o en revisión: se puede volver a analizar con el radio explorado.
  editable: boolean;
}) {
  const [verGrupo, setVerGrupo] = useState(true);
  const [verRadio, setVerRadio] = useState(true);
  const radioKm = radioM / 1000;
  const [km, setKm] = useState(radioKm);
  const [verTodos, setVerTodos] = useState(false);
  const [yaExploro, setYaExploro] = useState(false);
  const [resaltados, setResaltados] = useState<{ id: string; color: string; verRadio: boolean }[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  // Negocio señalado y de dónde vino: desde el mapa, la lista se desplaza hasta su renglón.
  const [senalado, setSenalado] = useState<{ id: string; desde: "mapa" | "lista" } | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (senalado?.desde !== "mapa" || !lista.current) return;
    const fila = lista.current.querySelector<HTMLElement>(`[data-id="${CSS.escape(senalado.id)}"]`);
    if (!fila) return;
    const caja = lista.current;
    if (fila.offsetTop < caja.scrollTop || fila.offsetTop + fila.offsetHeight > caja.scrollTop + caja.clientHeight) {
      caja.scrollTop = fila.offsetTop - caja.clientHeight / 2 + fila.offsetHeight / 2;
    }
  }, [senalado]);

  const mio = puntos.find((p) => p.mio);
  const grupo = puntos.filter((p) => !p.mio);
  const explorando = verTodos || km !== radioKm;

  // Ficha de cada negocio por id (entorno y grupo), para resaltarlo o analizarlo desde cualquier lado.
  const fichas = useMemo(() => {
    const m = new Map<string, { nombre: string; lat: number; lng: number; distanciaM: number | null; expediente: { id: string; folio: number } | null }>();
    for (const g of grupoLugares) m.set(g.id, { ...g, distanciaM: null });
    for (const e of entorno) m.set(e.id, e);
    return m;
  }, [entorno, grupoLugares]);

  // Los del grupo ya llevan su etiqueta (A, B, C): no se repiten como punto.
  const cercaDelGrupo = (e: NegocioCercano) =>
    grupoLugares.some((g) => g.id === e.id || (Math.abs(g.lat - e.lat) < 0.0003 && Math.abs(g.lng - e.lng) < 0.0003));
  const enRadio = useMemo(() => entorno.filter((e) => e.distanciaM <= km * 1000), [entorno, km]);
  const visibles = explorando ? enRadio.filter((e) => !cercaDelGrupo(e)) : [];
  const porAnillo = RADIOS_KM.filter((r) => r <= km).map((r, i) => ({
    km: r,
    tono: TONOS_ANILLO[i],
    n: enRadio.filter((e) => e.distanciaM > (r - 3) * 1000 && e.distanciaM <= r * 1000).length,
  }));

  const enlaceDe = (id: string) => {
    const f = fichas.get(id);
    return { texto: f?.expediente ? `Ver su expediente ${folioDe(f.expediente.folio)}` : "Analizar este negocio", id };
  };
  const listaResaltados: Resaltado[] = resaltados.flatMap((r) => {
    const f = fichas.get(r.id);
    if (!f) return [];
    return [{ id: r.id, numero: COLORES.indexOf(r.color) + 1, nombre: f.nombre, detalle: f.distanciaM !== null ? distancia(f.distanciaM) : "del grupo", lat: f.lat, lng: f.lng, color: r.color, verRadio: r.verRadio, enlace: enlaceDe(r.id) }];
  });

  function resaltar(id: string) {
    setAviso(null);
    if (resaltados.some((r) => r.id === id)) return;
    const libre = COLORES.find((c) => !resaltados.some((r) => r.color === c));
    if (!libre) {
      setAviso("Ya hay 4 resaltados: quita uno para resaltar otro.");
      return;
    }
    setResaltados([...resaltados, { id, color: libre, verRadio: false }]);
  }
  const quitar = (id: string) => setResaltados(resaltados.filter((r) => r.id !== id));
  const cambiarRadioPropio = (id: string, v: boolean) => setResaltados(resaltados.map((r) => (r.id === id ? { ...r, verRadio: v } : r)));

  function verTodosLosDelGiro(si: boolean) {
    setYaExploro(true);
    setVerTodos(si);
    if (!si) setKm(radioKm);
  }

  function elegirKm(n: number) {
    setKm(n);
    setYaExploro(true);
    if (n !== radioKm) setVerTodos(true);
  }

  const camara: Camara =
    mio && explorando
      ? { lat: mio.lat, lng: mio.lng, zoom: 12, pitch: 20, bearing: 0, duracion: 1200, encuadrarRadio: km * 1000 }
      : { lat: mio?.lat ?? 0, lng: mio?.lng ?? 0, zoom: 14.2, pitch: 50, bearing: -18, duracion: yaExploro ? 1200 : 0 };

  const fichaSenalada = senalado ? fichas.get(senalado.id) : null;
  const marcaSenalada = fichaSenalada
    ? { lat: fichaSenalada.lat, lng: fichaSenalada.lng, texto: `${fichaSenalada.nombre}${fichaSenalada.distanciaM !== null ? ` · ${distancia(fichaSenalada.distanciaM)}` : ""}` }
    : null;

  const puntosConEnlace = puntos.map((p) => (p.mio || !p.enlace ? p : { ...p, enlace: enlaceDe(p.enlace.id) }));
  const fichaConfirmar = confirmar ? fichas.get(confirmar) : null;

  return (
    <div className="eye">
      <div className="stage stage--mapa">
        {mio ? (
          <MapaZona
            puntos={puntosConEnlace}
            radioM={radioM}
            llave={llave}
            pausado={pausado}
            verGrupo={verGrupo}
            verRadio={verRadio}
            camara={camara}
            entorno={visibles.map((e) => ({ ...e, detalle: `${distancia(e.distanciaM)}${e.conSitio ? " · con sitio web" : ""}` }))}
            anillosKm={explorando ? RADIOS_KM.filter((r) => r <= km && (r * 1000 !== radioM || !verRadio)) : []}
            resaltados={explorando ? listaResaltados : []}
            alTocarPunto={resaltar}
            alEnlace={(id) => setConfirmar(id)}
            compacto={explorando && km > radioKm}
            senalado={explorando ? marcaSenalada : null}
            alSenalar={(id) => setSenalado(id ? { id, desde: "mapa" } : null)}
          />
        ) : (
          <div className="mapa-pausa">El mapa aparece cuando el negocio esté ubicado en los datos abiertos.</div>
        )}
        {fichaConfirmar && confirmar ? (
          <ConfirmarAnalisis
            origenId={diagnosticoId}
            folio={folio}
            lugar={confirmar}
            nombre={fichaConfirmar.nombre}
            expediente={fichaConfirmar.expediente}
            radioKm={radioKm}
            analizado={analizado}
            alCerrar={() => setConfirmar(null)}
          />
        ) : null}
      </div>
      <div style={{ display: "grid", gap: 16 }}>
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Capas</span>
          </div>
          <div className="panel__body layers">
            <label className="toggle">
              <span>Su negocio</span>
              <input type="checkbox" checked disabled readOnly />
            </label>
            <label className={`toggle${grupo.length ? "" : " off"}`}>
              <span>Grupo de comparación</span>
              <input type="checkbox" checked={verGrupo} disabled={!grupo.length} onChange={(e) => setVerGrupo(e.target.checked)} />
            </label>
            <label className={`toggle${mio ? "" : " off"}`}>
              <span>Radio de {radioKm} km</span>
              <input type="checkbox" checked={verRadio} disabled={!mio} onChange={(e) => setVerRadio(e.target.checked)} />
            </label>
            {mio ? (
              <>
                <div className="field" style={{ gap: 6 }}>
                  <span className="seg__titulo">Explorar a</span>
                  <div className="seg" role="group" aria-label="Radio para explorar">
                    {RADIOS_KM.map((r) => (
                      <button key={r} type="button" aria-pressed={km === r} onClick={() => elegirKm(r)}>
                        {r} km
                      </button>
                    ))}
                  </div>
                </div>
                <label className="toggle">
                  <span>
                    Todos los del giro <span className="muted">· {enRadio.length}</span>
                  </span>
                  <input type="checkbox" checked={explorando} onChange={(e) => verTodosLosDelGiro(e.target.checked)} />
                </label>
                {explorando ? (
                  <ul className="leyenda-anillos">
                    {porAnillo.map((a) => (
                      <li key={a.km}>
                        <i style={{ background: a.tono }} />
                        <span>
                          {a.km - 3}–{a.km} km
                        </span>
                        <span className="meta">{a.n}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
            <label className="toggle off">
              <span>Cuadrícula de búsqueda · V2</span>
              <input type="checkbox" disabled />
            </label>
            {mio && km !== radioKm ? <AnalizarConRadio diagnosticoId={diagnosticoId} km={km} radioKm={radioKm} editable={editable} /> : null}
          </div>
        </div>

        {mio && explorando ? (
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Resaltados</span>
              <span className="muted">{resaltados.length} de 4</span>
            </div>
            <div className="panel__body">
              {listaResaltados.length ? (
                <ul className="resaltados">
                  {listaResaltados.map((r) => (
                    <li key={r.id}>
                      <i style={{ background: r.color }} />
                      <span>
                        {r.numero} · {r.nombre}
                        <span className="meta"> · {r.detalle}</span>
                      </span>
                      <span className="resaltados__acciones">
                        <label>
                          <input type="checkbox" checked={r.verRadio} onChange={(e) => cambiarRadioPropio(r.id, e.target.checked)} /> su radio de {radioKm} km
                        </label>
                        <button type="button" className="link-boton" onClick={() => setConfirmar(r.id)}>
                          {r.enlace?.texto}
                        </button>
                        <button type="button" className="link-boton" onClick={() => quitar(r.id)}>
                          Quitar
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Toca un punto del mapa o elige en la lista para resaltarlo con su color.</p>
              )}
              {aviso ? <p className="aviso-error">{aviso}</p> : null}
              <div className="lista-entorno" role="list" aria-label={`Negocios del giro a ${km} km`} ref={lista} onMouseLeave={() => setSenalado(null)}>
                {enRadio.map((e) => {
                  const r = resaltados.find((x) => x.id === e.id);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      role="listitem"
                      data-id={e.id}
                      className={senalado?.id === e.id ? "senalado" : undefined}
                      onClick={() => (r ? quitar(e.id) : resaltar(e.id))}
                      onMouseEnter={() => setSenalado({ id: e.id, desde: "lista" })}
                      onFocus={() => setSenalado({ id: e.id, desde: "lista" })}
                      aria-pressed={Boolean(r)}
                    >
                      <i style={{ background: r ? r.color : TONOS_ANILLO[Math.min(3, Math.floor((e.distanciaM - 1) / 3000))] }} />
                      <span>{e.nombre}</span>
                      <span className="meta">
                        {distancia(e.distanciaM)}
                        {e.expediente ? ` · ${folioDe(e.expediente.folio)}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="muted">
                {enRadio.length} {plural} a {km} km{recortado ? " (los 600 más cercanos)" : ""}, sin repetir los que aparecen en el DENUE y en Overture.
              </p>
            </div>
          </div>
        ) : null}

        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Negocios cercanos del giro</span>
            <span className="muted">{fuente}</span>
          </div>
          <div className="panel__body">
            {grupo.length ? (
              <ul className="group-list">
                {grupo.map((p) => (
                  <li key={p.clave}>
                    <span className="pos">{p.clave}</span>
                    <span>{p.nombre}</span>
                    <span className="meta">{p.detalle}</span>
                  </li>
                ))}
                {mio ? (
                  <li>
                    <span className="pos">·</span>
                    <span className="me">{mio.nombre}</span>
                    <span className="meta">su negocio</span>
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="muted">Todavía no hay grupo de comparación: sale al correr el análisis.</p>
            )}
            <p className="muted">
              Los más cercanos que publican sitio web, por distancia.{conteo !== null ? ` ${conteo} ${plural} a ${radioKm} km según ${fuenteConteo}.` : ""}
            </p>
            <Link href={`/presentacion/${diagnosticoId}`} className="btn">
              Ver entrada cinematográfica
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

// "¿Analizamos a este negocio?": crea su expediente con su propio entorno y corre el análisis.
function ConfirmarAnalisis({
  origenId,
  folio,
  lugar,
  nombre,
  expediente,
  radioKm,
  analizado,
  alCerrar,
}: {
  origenId: string;
  folio: string;
  lugar: string;
  nombre: string;
  expediente: { id: string; folio: number } | null;
  radioKm: number;
  analizado: boolean;
  alCerrar: () => void;
}) {
  const [estado, accion, enviando] = useActionState(analizarNegocioCercano, null);
  return (
    <div className="confirmar" role="dialog" aria-label={`Analizar ${nombre}`}>
      {expediente ? (
        <>
          <p className="confirmar__titulo">{nombre} ya tiene expediente</p>
          <p className="muted">Se analizó como {folioDe(expediente.folio)}, con su propio entorno.</p>
          <div className="row">
            <Link href={`/expedientes/${expediente.id}?pestana=ojo`} className="btn btn--primary">
              Abrir {folioDe(expediente.folio)}
            </Link>
            <button type="button" className="btn" onClick={alCerrar}>
              Cerrar
            </button>
          </div>
        </>
      ) : (
        <form action={accion} style={{ display: "grid", gap: 10 }}>
          <input type="hidden" name="origenId" value={origenId} />
          <input type="hidden" name="lugar" value={lugar} />
          <p className="confirmar__titulo">¿Analizamos a {nombre}?</p>
          <p className="muted">
            Se crea su expediente con él como negocio principal, su entorno de {radioKm} km y sus propios negocios cercanos, y se corre el mismo análisis. Queda
            ligado a {folio}.
          </p>
          {!analizado ? <p className="aviso-error">Primero termina el análisis de {folio}.</p> : null}
          {estado?.error ? <p className="aviso-error">{estado.error}</p> : null}
          <div className="row">
            <button className="btn btn--primary" disabled={!analizado || enviando}>
              {enviando ? "Creando el expediente…" : "Sí, analizar"}
            </button>
            <button type="button" className="btn" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// El radio explorado también puede volverse el del análisis (vuelve a correrlo).
function AnalizarConRadio({ diagnosticoId, km, radioKm, editable }: { diagnosticoId: string; km: number; radioKm: number; editable: boolean }) {
  const [estado, accion, enviando] = useActionState(cambiarRadioAnalisis, null);
  if (!editable) return <p className="muted">El informe ya está publicado: el análisis se queda con {radioKm} km.</p>;
  return (
    <form action={accion} className="analizar-radio">
      <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
      <input type="hidden" name="radio" value={km * 1000} />
      <p>
        El análisis usa {radioKm} km. Analizar con {km} km cambia el conteo del giro y de dónde salen los candidatos del grupo, y reinicia la revisión de hallazgos.
      </p>
      {estado?.error ? <p className="aviso-error">{estado.error}</p> : null}
      <button className="btn" disabled={enviando}>
        {enviando ? "Iniciando…" : `Analizar con ${km} km`}
      </button>
    </form>
  );
}
