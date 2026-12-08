import type { SitioComparado } from "@/features/analisis/reglas";

const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" }).format(new Date(iso));

// Pestaña "Sitio web": los hechos del sitio del negocio, cada uno con su evidencia.
export function SitioWeb({
  negocio,
  capturaUrl,
  capturaFecha,
  diagnosticoId,
}: {
  negocio: SitioComparado;
  capturaUrl: string | null;
  capturaFecha: Date | null;
  diagnosticoId: string;
}) {
  const s = negocio.sitio;
  if (!s) return <p className="muted">El negocio no tiene sitio propio registrado o todavía no se analiza.</p>;
  if (!s.ok) return <p className="aviso-error">No se pudo leer {s.url}: {s.error}</p>;
  const filas: [string, string, string | undefined][] = [
    ["Páginas leídas", s.paginas.map((p) => p.replace(/^https?:\/\/(www\.)?/, "")).join(" · "), undefined],
    ["HTTPS y versión móvil", `${s.https ? "HTTPS" : "Sin HTTPS"} · ${s.viewport ? "con versión móvil" : "sin etiqueta de versión móvil"}`, undefined],
    [
      "Teléfono",
      s.telefonoClicable ? `Clicable (${s.telefonos.enlazados.join(", ")})` : s.telefonos.comoTexto.length ? `Solo como texto (${s.telefonos.comoTexto.join(", ")})` : "No se encontró",
      s.telefonos.evidencia?.fragmento,
    ],
    [
      "WhatsApp",
      s.whatsapp.enlaces ? `${s.whatsapp.enlaces} enlaces · ${s.whatsapp.numeros.length || "sin"} número${s.whatsapp.numeros.length === 1 ? "" : "s"} · ${s.whatsapp.prellenado ? "con" : "sin"} mensaje prellenado` : "Sin enlace directo",
      s.whatsapp.evidencia?.fragmento,
    ],
    ["Contacto en la primera pantalla", negocio.render ? (negocio.render.visible ? "Sí, a la vista en 390×844" : `No${negocio.render.primeroPx !== null ? `; el primero está a ${negocio.render.primeroPx} px` : ""}`) : "Sin medir (falta Cloudflare)", undefined],
    ["Reserva en línea", s.reserva?.proveedor ?? "No", s.reserva?.evidencia.fragmento],
    ["Formulario", s.formulario.hay ? "Sí" : "No", undefined],
    ["Tratamientos", `${s.tratamientos.paginas.length} páginas propias · menciona ${s.tratamientos.mencionados.join(", ") || "ninguno"}`, s.tratamientos.paginas.slice(0, 5).map((p) => p.texto || p.url).join(" · ") || undefined],
    ["Precios o financiamiento", s.precios.tipo ?? "No se ven", s.precios.evidencia?.fragmento],
    ["Carga en celular", typeof negocio.lcpMs === "number" ? `${(negocio.lcpMs / 1000).toFixed(1)} s (PageSpeed, laboratorio)` : "Sin medir (falta PageSpeed)", undefined],
    ["Medición", `${negocio.medicion ?? "No detectada"}${s.medicion.ids.length ? ` · ${s.medicion.ids.join(", ")}` : ""}${s.medicion.plataforma ? ` · hecho en ${s.medicion.plataforma}` : ""}`, undefined],
    ["Teléfono para buscadores", s.datosEstructurados.telefonos.join(", ") || "No declara", undefined],
  ];
  return (
    <div className="grid2">
      <div className="panel">
        <div className="panel__head">
          <span className="panel__title">Hechos del sitio</span>
          <span className="muted">Leído el {fecha(s.leidoEn)}</span>
        </div>
        <div className="table-wrap">
          <table className="t" style={{ minWidth: 520 }}>
            <tbody>
              {filas.map(([k, v, ev]) => (
                <tr key={k} className="vacia">
                  <td style={{ width: 190, color: "var(--ink-3)" }}>{k}</td>
                  <td>
                    {v}
                    {ev ? <div className="mono muted" style={{ fontSize: 12 }}>«{ev}»</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel">
        <div className="panel__head">
          <span className="panel__title">Captura móvil</span>
          {capturaFecha ? <span className="muted">390×844 · {fecha(capturaFecha.toISOString())}</span> : null}
        </div>
        <div className="panel__body">
          <a href={`/seo?expediente=${diagnosticoId}`} className="btn" style={{ justifySelf: "start" }}>
            Análisis SEO de esta página
          </a>
          {capturaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={capturaUrl} alt="Primera pantalla de la página del negocio en un celular" style={{ width: "100%", maxWidth: 300, border: "1px solid var(--line)" }} />
          ) : (
            <p className="muted">Sin captura: se toma con la llave de Cloudflare Browser Run.</p>
          )}
        </div>
      </div>
    </div>
  );
}
