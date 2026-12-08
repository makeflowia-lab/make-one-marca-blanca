import { mapaEstatico, urlTesela, type PuntoMapa } from "@/features/mapa/teselas";

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(3)}%`;

// Mapa del informe: el negocio, su grupo de comparación y el anillo del radio sobre teselas de CARTO.
// Se arma al abrir el informe (no se guarda la imagen) y se imprime igual que el resto del informe.
export function MapaInforme({
  centro,
  radioM,
  puntos,
  llave,
  leyenda,
}: {
  centro: { lat: number; lng: number };
  radioM: number;
  puntos: PuntoMapa[];
  llave: string | null;
  leyenda: string;
}) {
  const m = mapaEstatico(centro, radioM, puntos);
  const grupo = m.puntos.filter((p) => !p.mio);
  return (
    <figure className="mapa-informe" aria-labelledby="t-mapa">
      <div className="mapa-informe__lienzo" style={{ aspectRatio: `${m.W} / ${m.H}` }}>
        {m.teselas.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${t.x}-${t.y}`}
            src={urlTesela(t, llave)}
            alt=""
            className="mapa-informe__tesela"
            style={{ left: pct(t.left, m.W), top: pct(t.top, m.H), width: pct(t.lado + 0.6, m.W), height: pct(t.lado + 0.6, m.H) }}
          />
        ))}
        <svg className="mapa-informe__radio" viewBox={`0 0 ${m.W} ${m.H}`} aria-hidden="true">
          <circle cx={m.radio.cx} cy={m.radio.cy} r={m.radio.r} />
        </svg>
        {(["pantalla", "impresion"] as const).flatMap((medio) =>
          m.puntos.map((p) => {
            const e = medio === "pantalla" ? p.etiqueta : p.etiquetaImpresion;
            return (
              <span
                key={`${medio}-${p.clave}`}
                className={`mapa-informe__rotulo mapa-informe__rotulo--${medio}${p.mio ? " mapa-informe__rotulo--mio" : ""}`}
                style={{ left: pct(e.x, m.W), top: pct(e.y, m.H) }}
              >
                <b>{p.mio ? p.nombre : `${p.clave} · ${p.nombre}`}</b>
                <small>{p.detalle}</small>
              </span>
            );
          }),
        )}
        {m.puntos.map((p) => (
          <span key={`p-${p.clave}`} className={`mapa-informe__pin mapa-informe__pin--mapa${p.mio ? " mapa-informe__pin--mio" : ""}`} style={{ left: pct(p.x, m.W), top: pct(p.y, m.H) }}>
            {p.mio ? "" : p.clave}
          </span>
        ))}
        <span className="mapa-informe__atribucion">© OpenStreetMap contributors, © CARTO</span>
      </div>
      <figcaption id="t-mapa">
        <span>{leyenda}</span>
        <ol className="mapa-informe__leyenda">
          <li>
            <span className="mapa-informe__pin mapa-informe__pin--mio" /> Su negocio
          </li>
          {grupo.map((p) => (
            <li key={p.clave}>
              <span className="mapa-informe__pin">{p.clave}</span> {p.nombre} · {p.detalle}
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}
