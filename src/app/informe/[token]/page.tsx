import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { informePublico } from "@/features/informe/publico";
import { planDe, registrarVista, textoDe, type HallazgoGuardado } from "@/features/diagnosticos/expediente";
import { BotonImprimir, ImprimirAlAbrir } from "@/features/informe/Imprimir";
import { MapaInforme } from "@/features/informe/MapaInforme";
import { mapaEstatico } from "@/features/mapa/teselas";
import { llavePublica } from "@/features/proveedores/servicio";
import { estadoPresupuestoMapa, registrarTiles } from "@/features/mapa/presupuesto";
import { MARCA, esDominioMapas } from "@/config/marca";

// Informe que recibe el dueño del negocio. Calca el prototipo aprobado del informe
// (docs/prototipo/diagnostico-clinica-dental-x.html) con datos reales. Sin Google Maps: lo que allá
// venía de Google aquí sale del DENUE (INEGI), de Overture y de su sitio web.

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await informePublico(token);
  return { title: e ? `Diagnóstico · ${e.n.name}` : "Informe no disponible", robots: { index: false, follow: false } };
}

const fechaLarga = (d: Date | string) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" }).format(new Date(d)).replace(".", "");
const fechaHora = (d: Date | string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" })
    .format(new Date(d))
    .replace(".", "");
const distancia = (m: number | null) => (m === null ? "—" : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
const seg = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const PRIO: Record<number, [string, string]> = { 1: ["", "Prioridad alta"], 2: ["mid", "Prioridad media"], 3: ["low", "Prioridad baja"] };

export default async function Informe({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ imprimir?: string; pdf?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const e = await informePublico(token);
  if (!e) notFound();
  const { d, n } = e;

  // Aperturas del dueño: no se cuentan las del equipo ni la copia que genera el PDF.
  const { userId } = await auth();
  if (!userId && !sp.pdf) {
    const ua = (await headers()).get("user-agent") ?? "";
    await registrarVista(d.id, /mobile|android|iphone/i.test(ua) ? "celular" : "computadora").catch(() => {});
  }
  const [registro] =
    n.openDataSource && n.openDataId
      ? await db
          .select()
          .from(schema.openPlaces)
          .where(and(eq(schema.openPlaces.source, n.openDataSource), eq(schema.openPlaces.sourceId, n.openDataId)))
          .limit(1)
      : [];

  const folio = `DX-${new Date(d.createdAt).getFullYear()}-${String(d.folio).padStart(4, "0")}`;
  const g = e.giro;
  const Plural = g.plural[0].toUpperCase() + g.plural.slice(1);
  const Los = g.los[0].toUpperCase() + g.los.slice(1);
  const giroTexto = n.giroLabel ? n.giroLabel[0].toUpperCase() + n.giroLabel.slice(1) : Plural;
  const persona = g.salud ? "paciente" : "cliente";
  const fuenteConteo = d.analysis.fuenteConteo === "Overture" ? "Overture Maps" : "el INEGI";
  const km = d.radiusM / 1000;
  const conteo = d.analysis.conteoRadio ?? null;
  const ediciones = d.analysis.ediciones ?? [];
  const edDenue = ediciones.find((x) => x.startsWith("DENUE"));
  const edOverture = ediciones.find((x) => x.startsWith("Overture"));
  const s = e.negocio.sitio;
  const sitioFecha = s?.leidoEn ? fechaHora(s.leidoEn) : null;
  const ops = e.oportunidades.filter((h) => h.status === "aprobado");
  const fortalezas = e.fortalezas.filter((h) => h.status === "aprobado");
  const visibles = ops.slice(0, 8);
  const anexo = ops.slice(8);
  const cmp = e.comparacion;
  const grupo = e.competidores.filter((c) => !c.excluded && c.letra);

  // Mapa de ubicación (antes del índice): el negocio y su grupo sobre teselas de CARTO. La llave solo
  // viaja en tu dominio de mapas (CARTO valida el dominio); los tiles cuentan para el freno del mapa.
  const host = (await headers()).get("host") ?? "";
  const enDominioMapas = esDominioMapas(host);
  const puntosMapa =
    n.lat !== null && n.lng !== null
      ? [
          { clave: "negocio", nombre: n.name, detalle: "su negocio", lat: n.lat, lng: n.lng, mio: true },
          ...grupo.filter((c) => c.lat !== null && c.lng !== null).map((c) => ({ clave: c.letra!, nombre: c.name, detalle: distancia(c.distanceM), lat: c.lat!, lng: c.lng! })),
        ]
      : [];
  const [frenoMapa, llaveMapa] = puntosMapa.length
    ? await Promise.all([estadoPresupuestoMapa(d.organizationId), enDominioMapas ? llavePublica(d.organizationId, "carto_basemaps") : null])
    : [null, null];
  const verMapa = puntosMapa.length > 1 && frenoMapa?.estado !== "pausa";
  if (verMapa) {
    const teselas = mapaEstatico({ lat: n.lat!, lng: n.lng! }, d.radiusM, puntosMapa).teselas.length;
    await registrarTiles(d.organizationId, teselas).catch(() => {});
  }
  const plan = planDe(ops);
  const opId = (h: HallazgoGuardado) => `OP-${String(ops.indexOf(h) + 1).padStart(2, "0")}`;
  const conCodigo = (codigo: string) => ops.find((h) => h.code === codigo);
  const lcpGrupo = e.grupo.filter((g) => typeof g.lcpMs === "number");
  const pasoOmitido = (nombre: string) => (d.analysis.log ?? []).find((p) => p.paso.startsWith(nombre))?.estado !== "hecho";

  const resumen = [
    conteo !== null ? `Hay ${conteo} ${g.plural} a ${km} km o menos de su negocio, según ${fuenteConteo}.` : null,
    ops[0] ? textoDe(ops[0]) : null,
    cmp && cmp.conSitio
      ? `Frente a ${g.los} ${cmp.conSitio} ${g.plural} más ${g.cercanos} que publican sitio web, tiene ${cmp.ventajas} ${cmp.ventajas === 1 ? "ventaja" : "ventajas"}, ${cmp.brechas} ${cmp.brechas === 1 ? "brecha" : "brechas"} y ${cmp.iguales} factores iguales.`
      : fortalezas[0]
        ? textoDe(fortalezas[0])
        : null,
  ].filter(Boolean) as string[];

  const pins: string[] = [];
  if (s?.ok) {
    if (e.negocio.render) pins.push(e.negocio.render.visible ? "En la primera pantalla del celular se ve cómo escribirle o llamarle." : "En la primera pantalla del celular no hay botón de WhatsApp ni de llamada.");
    pins.push(s.telefonoClicable ? "Su teléfono se puede tocar para llamar." : s.telefonos.comoTexto.length ? "El teléfono es texto: no se puede tocar para llamar." : "No encontramos un teléfono en su página.");
    pins.push(s.whatsapp.enlaces ? `Tiene enlace directo a WhatsApp${s.whatsapp.prellenado ? ", con mensaje prellenado" : ""}.` : "No tiene enlace directo a WhatsApp.");
    pins.push(s.reserva ? `Permite agendar en línea con ${s.reserva.proveedor}.` : "No permite agendar en línea.");
  }

  const maxLcp = Math.max(8000, ...[e.negocio, ...e.grupo].map((x) => (typeof x.lcpMs === "number" ? x.lcpMs : 0)));
  const barras = [e.negocio, ...lcpGrupo].filter((x) => typeof x.lcpMs === "number");
  const mfia = ops.filter((h) => h.partes.quien.includes(MARCA.empresa));
  const wa = e.ajustes.whatsappContacto;

  const contacto = [
    { paso: "Paso 1 · Búsqueda", clase: "", chip: null as null | [string, string], texto: "Su lugar en Google cambia con cada persona; compruébelo como se indica en la sección 02." },
    {
      paso: "Paso 2 · Datos públicos",
      clase: n.website ? "ok" : "fric",
      chip: n.website ? (["chip--adv", "Sin fricción"] as [string, string]) : (["chip--gap", "Fricción"] as [string, string]),
      texto: n.website
        ? "Su negocio aparece con sitio web en los datos públicos."
        : n.websiteRegistrado
          ? "Los datos públicos enlazan una página suya que ya no abre."
          : "No encontramos un sitio propio de su negocio en los datos públicos.",
    },
    {
      paso: "Paso 3 · Página",
      clase: conCodigo("CONT-02") || !s?.ok ? "fric" : "ok",
      chip: conCodigo("CONT-02") || !s?.ok ? (["chip--gap", "Fricción"] as [string, string]) : (["chip--adv", "Sin fricción"] as [string, string]),
      texto: conCodigo("CONT-02") ? textoDe(conCodigo("CONT-02")!) : s?.ok ? "Su página abre bien en el celular." : "No pudimos leer su página.",
    },
    {
      paso: "Paso 4 · Mensaje",
      clase: conCodigo("CONT-01") || conCodigo("CONT-03") || conCodigo("CONT-04") ? "fric" : s?.ok ? "ok" : "fric",
      chip: conCodigo("CONT-01") || conCodigo("CONT-03") || conCodigo("CONT-04") || !s?.ok ? (["chip--gap", "Fricción"] as [string, string]) : (["chip--adv", "Sin fricción"] as [string, string]),
      texto: [conCodigo("CONT-04"), conCodigo("CONT-03"), conCodigo("CONT-01")].filter(Boolean).map((h) => textoDe(h!)).join(" ") || (s?.ok ? "Puede escribirle o llamarle desde su página." : "Sin página, el mensaje depende de otros canales."),
    },
  ];
  const fricciones = contacto.filter((c) => c.clase === "fric").length;

  return (
    <>
      <ImprimirAlAbrir activo={sp.imprimir === "1"} />
      <a className="skip" href="#contenido">
        Ir al contenido
      </a>
      <header className="topbar">
        <div className="wrap topbar__in">
          <div className="brand" aria-label={`${MARCA.empresa}, ${MARCA.lema}`}>
            <span className="brand__name">{MARCA.empresa}</span>
            <span className="brand__desc">{MARCA.lema}</span>
          </div>
          <div className="topbar__meta">
            <span className="label">Diagnóstico de captación</span>
            <span className="mono">{folio}</span>
          </div>
        </div>
      </header>

      <main id="contenido" className="wrap">
        <section className="cover" aria-labelledby="t-cover">
          <div className="cover__kicker">Diagnóstico de captación digital</div>
          <h1 id="t-cover">{n.name}</h1>
          <p className="cover__place">{[n.city, registro?.state].filter(Boolean).join(", ")} · {giroTexto}</p>
          <dl className="facts">
            <div>
              <dt>Folio</dt>
              <dd className="mono">{folio}</dd>
            </div>
            <div>
              <dt>Búsqueda analizada</dt>
              <dd>
                «{d.customerQuery}», {km} km alrededor de su negocio
              </dd>
            </div>
            <div>
              <dt>Sitio analizado</dt>
              <dd>{sitioFecha ?? "No tiene sitio propio registrado"}</dd>
            </div>
            <div>
              <dt>Datos públicos</dt>
              <dd>{ediciones.length ? ediciones.map((x) => (x.startsWith("DENUE") ? `INEGI, ${x}` : x)).join(" · ") : "INEGI, DENUE"}</dd>
            </div>
            <div>
              <dt>Revisión</dt>
              <dd>{d.approvedAt ? `Revisado por una persona el ${fechaLarga(d.approvedAt)}` : "Revisado por una persona"}</dd>
            </div>
            <div>
              <dt>Método</dt>
              <dd>Versión {d.methodVersion.replace(/^v/, "")} · ver sección 10</dd>
            </div>
            <div className="no-imprimir">
              <dt>Descargas</dt>
              <dd>
                <BotonImprimir>Imprimir o guardar como PDF</BotonImprimir> · <a href={`/informe/${token}/pdf`}>descargar PDF</a> ·{" "}
                <a href={`/informe/${token}/plan`}>plan de acción en Excel</a>
              </dd>
            </div>
          </dl>
          <p className="quote">No le estamos diciendo que su negocio esté mal. Le estamos mostrando qué oportunidades encontramos.</p>
          {verMapa ? (
            <MapaInforme
              centro={{ lat: n.lat!, lng: n.lng! }}
              radioM={d.radiusM}
              puntos={puntosMapa}
              llave={llaveMapa}
              leyenda={`Su negocio y ${g.los} ${puntosMapa.length - 1} ${g.plural} más ${g.cercanos} que publican sitio web, a ${km} km o menos.`}
            />
          ) : null}
          <nav className="toc" aria-label="Contenido del informe">
            <ol>
              {[
                ["resumen", "Resumen"],
                ["encuentran", "Le encuentran"],
                ["ven", "Lo que ven"],
                ["frente", "Frente a otros"],
                ["contacto", "Contacto"],
                ["fortalezas", "Fortalezas"],
                ["oportunidades", "Oportunidades"],
                ["plan", "Plan"],
                ["propuesta", "Propuesta"],
                ["metodo", "Método"],
              ].map(([id, t], i) => (
                <li key={id}>
                  <a href={`#${id}`}>
                    <span className="n">{String(i + 1).padStart(2, "0")}</span>
                    {t}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </section>

        <section id="resumen" className="sec" aria-labelledby="t-resumen">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">01</span>· Resumen
            </div>
            <h2 id="t-resumen">Lo que encontramos, en treinta segundos</h2>
          </div>
          <ul className="dash">
            {resumen.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div className="tally" role="list">
            <div role="listitem">
              <span className="v num">{ops.length}</span>
              <span className="l">oportunidades con evidencia</span>
            </div>
            <div role="listitem">
              <span className="v num">{fortalezas.length}</span>
              <span className="l">cosas que ya hace bien</span>
            </div>
            <div role="listitem">
              <span className="v num">3</span>
              <span className="l">preguntas que solo usted puede responder</span>
            </div>
          </div>
          <p className="small">
            Lo que no pudimos ver, como sus llamadas o su lugar exacto en Google para cada persona, está en la <a href="#metodo">sección 10</a>.
          </p>
        </section>

        <section id="encuentran" className="sec" aria-labelledby="t-encuentran">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">02</span>· Le encuentran
            </div>
            <h2 id="t-encuentran">
              {Los} {g.plural} que hay cerca de usted
            </h2>
            <p className="intro">
              Contamos {g.los} {g.plural} que registran los datos públicos a {km} km o menos de su negocio y tomamos como grupo de comparación a {g.los} más{" "}
              {g.cercanos} que publican su propio sitio web.
            </p>
          </div>
          <div className="two">
            <div className="gblock">
              <div className="gblock__head">
                <span className="gblock__title">Los más cercanos con sitio web</span>
                <span>Por distancia</span>
              </div>
              <ol className="results">
                <li className="is-mine">
                  <span className="pos">·</span>
                  <span className="name">
                    {n.name} <span className="chip chip--mine">Su negocio</span>
                  </span>
                  <span className="meta">{n.website ? "con sitio" : n.websiteRegistrado ? "su sitio no abre" : "sin sitio propio"}</span>
                </li>
                {grupo.map((c) => (
                  <li key={c.id}>
                    <span className="pos">{c.letra}</span>
                    <span className="name">{c.name}</span>
                    <span className="meta">{c.origin === "dueno" ? "lo nombró usted" : distancia(c.distanceM)}</span>
                  </li>
                ))}
              </ol>
              <div className="gblock__foot">
                <span>Fuente: {[edDenue ? `INEGI, ${edDenue}` : null, edOverture ? `Overture Maps (${edOverture.replace("Overture ", "")})` : null].filter(Boolean).join(" y ") || "datos públicos"} · datos transformados</span>
              </div>
            </div>
            <div style={{ display: "grid", gap: 16 }}>
              {conteo !== null ? (
                <div className="figure">
                  <span className="v num">{conteo}</span>
                  <span className="l">
                    {g.plural} operan a {km} km o menos de su negocio, según {fuenteConteo}
                    {d.analysis.fuenteConteo !== "Overture" && edDenue ? ` (${edDenue})` : ""}.
                  </span>
                </div>
              ) : null}
              <p className="small">
                Este no es el orden en que aparecen en Google: ese orden cambia con la ubicación, el teléfono y el historial de cada persona, y Make One no usa datos de
                Google Maps.
              </p>
              <div className="notice notice--accent">
                <span className="notice__k">Compruébelo usted</span>
                <p>Busque «{d.customerQuery}» en su celular desde su negocio y anote en qué lugar aparece. Así sabremos qué ve una persona que lo busca.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="ven" className="sec" aria-labelledby="t-ven">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">03</span>· Lo que ven
            </div>
            <h2 id="t-ven">Lo que ve un {persona}: sus datos públicos y su página</h2>
          </div>
          <div className="two two--rev">
            <div className="gblock">
              <div className="gblock__head">
                <span className="gblock__title">Su registro en datos públicos</span>
                <span>{registro ? (registro.source === "denue" ? `INEGI · ${registro.release}` : registro.release) : `Capturado por ${MARCA.empresa}`}</span>
              </div>
              <dl className="kv">
                <div>
                  <dt>Nombre</dt>
                  <dd>{registro?.name ?? n.name}</dd>
                </div>
                {registro?.address ? (
                  <div>
                    <dt>Dirección</dt>
                    <dd>{registro.address}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Sitio web</dt>
                  <dd>{n.website ? "Registrado" : n.websiteRegistrado ? "Registrado, pero no abre" : "No registrado"}</dd>
                </div>
                {registro ? (
                  <div>
                    <dt>Teléfono</dt>
                    <dd>{registro.hasPhone ? "Registrado" : "No registrado"}</dd>
                  </div>
                ) : null}
                {registro?.employeesBand ? (
                  <div>
                    <dt>Personal</dt>
                    <dd>{registro.employeesBand}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="gblock__foot">
                <span>Datos públicos, mostrados tal cual</span>
              </div>
            </div>

            <div style={{ display: "grid", gap: 24 }}>
              <div className="evidence">
                {e.capturaId ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="shot" src={`/informe/${token}/captura`} alt="Primera pantalla de la página del negocio en un celular" />
                    <span className="ev-cap">E-01 · captura móvil 390×844 · {e.capturaFecha ? fechaHora(e.capturaFecha) : ""}</span>
                  </div>
                ) : null}
                {pins.length ? (
                  <ol className="pins">
                    {pins.map((p, i) => (
                      <li key={p}>
                        <span className="pin">{i + 1}</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="small">No tiene una página propia que podamos leer.</p>
                )}
              </div>

              {typeof e.negocio.lcpMs === "number" ? (
                <figure className="chart" style={{ margin: 0 }}>
                  <h3>
                    En la prueba de laboratorio, su página tardó {seg(e.negocio.lcpMs)} en mostrar su contenido principal
                    {lcpGrupo.length ? `; las del grupo, entre ${seg(Math.min(...lcpGrupo.map((g) => g.lcpMs!)))} y ${seg(Math.max(...lcpGrupo.map((g) => g.lcpMs!)))}` : ""}
                  </h3>
                  <div className="hbars" role="img" aria-label="Tiempo de carga del contenido principal en un celular simulado">
                    <div className="hbars__ref" style={{ ["--x" as string]: 4000 / maxLcp }} aria-hidden="true">
                      <span>Umbral de Google: 4 s</span>
                    </div>
                    {barras.map((b) => (
                      <div key={b.clave} className={`hbars__row${b.clave === "negocio" ? " is-focus" : ""}`}>
                        <span className="hbars__label">{b.clave === "negocio" ? "Su negocio" : `Negocio ${b.clave}`}</span>
                        <span className="hbars__track">
                          <span className="hbars__bar" style={{ ["--v" as string]: b.lcpMs! / maxLcp }} title={`${seg(b.lcpMs!)}`} />
                          <span className="hbars__val">{seg(b.lcpMs!)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <figcaption className="src">
                    PageSpeed Insights · prueba de laboratorio con celular simulado · con visitas reales, Google considera deficiente más de 4 s · la cifra varía entre corridas y
                    no mide visitas reales
                  </figcaption>
                </figure>
              ) : null}
            </div>
          </div>
        </section>

        <section id="frente" className="sec" aria-labelledby="t-frente">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">04</span>· Frente a otros
            </div>
            <h2 id="t-frente">
              Frente a {g.los} {g.plural} más {g.cercanos} que publican sitio web
            </h2>
            <p className="intro">Comparamos hechos, no calificaciones. Marcamos una brecha solo cuando la mayoría del grupo tiene algo que usted no, y una ventaja en el caso contrario.</p>
          </div>
          {cmp && cmp.filas.length ? (
            <>
              <div className="tally" role="list">
                <div role="listitem">
                  <span className="v num">{cmp.ventajas}</span>
                  <span className="l">{cmp.ventajas === 1 ? "ventaja" : "ventajas"}</span>
                </div>
                <div role="listitem">
                  <span className="v num">{cmp.brechas}</span>
                  <span className="l">{cmp.brechas === 1 ? "brecha" : "brechas"}</span>
                </div>
                <div role="listitem">
                  <span className="v num">{cmp.iguales}</span>
                  <span className="l">factores iguales</span>
                </div>
              </div>
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Matriz de comparación; se desplaza horizontalmente en pantallas pequeñas">
                <table className="matrix">
                  <caption className="sr-only">Comparación de {n.name} con los negocios del grupo</caption>
                  <colgroup>
                    <col className="c-f" />
                    <col className="c-m" />
                    {grupo.map((c) => (
                      <col key={c.id} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="col-f">
                        Factor
                      </th>
                      <th scope="col" className="col-m">
                        Su negocio
                      </th>
                      {grupo.map((c) => (
                        <th key={c.id} scope="col">
                          {c.letra}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="grp">
                      <th colSpan={grupo.length + 2} scope="colgroup">
                        <span className="grp-label">Datos públicos · {[edDenue ? "INEGI" : null, edOverture ? "Overture" : null].filter(Boolean).join(" y ") || "abiertos"}</span>
                      </th>
                    </tr>
                    <tr>
                      <th scope="row" className="col-f">
                        Distancia
                      </th>
                      <td className="col-m">—</td>
                      {grupo.map((c) => (
                        <td key={c.id}>{c.origin === "dueno" ? "—" : distancia(c.distanceM)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row" className="col-f">
                        Página en Facebook registrada
                      </th>
                      <td className="col-m">{registro?.facebook ? "Sí" : "—"}</td>
                      {grupo.map((c) => (
                        <td key={c.id}>{c.facebook ? "Sí" : "No"}</td>
                      ))}
                    </tr>
                    <tr className="grp">
                      <th colSpan={grupo.length + 2} scope="colgroup">
                        <span className="grp-label">Sitio web · analizado el {sitioFecha ?? fechaLarga(d.updatedAt)}</span>
                      </th>
                    </tr>
                    {cmp.filas.map((f) => (
                      <tr key={f.clave}>
                        <th scope="row" className="col-f">
                          {f.factor}
                        </th>
                        {f.celdas.map((c, i) =>
                          i === 0 ? (
                            <td key={c.clave} className="col-m">
                              {c.texto}
                              {f.marca ? <span className={`chip ${f.marca === "brecha" ? "chip--gap" : "chip--adv"}`}>{f.marca === "brecha" ? "Brecha" : "Ventaja"}</span> : null}
                            </td>
                          ) : (
                            <td key={c.clave}>{c.texto}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="legend">
                <span>— No aplica: sin sitio propio o no se pudo leer.</span>
                <span>Brecha: la mayoría del grupo lo tiene y usted no. Ventaja: usted lo tiene y la mayoría no.</span>
                <span>De los negocios del grupo solo se muestran hechos públicos, sin juicios ni datos de contacto.</span>
              </div>
            </>
          ) : (
            <p className="small">Sin página propia que comparar: la comparación se hace sobre su sitio web.</p>
          )}
        </section>

        <section id="contacto" className="sec" aria-labelledby="t-contacto">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">05</span>· Contacto
            </div>
            <h2 id="t-contacto">Del buscador a un mensaje: dónde se detiene el {persona}</h2>
            <p className="intro">
              Seguimos el camino de alguien que lo busca desde su celular.{" "}
              {fricciones ? `${fricciones === 1 ? "Uno" : fricciones} de los cuatro pasos ${fricciones === 1 ? "tiene" : "tienen"} una fricción que se puede quitar.` : "No encontramos fricciones en su página."}
            </p>
          </div>
          <ol className="path">
            {contacto.map((c) => (
              <li key={c.paso} className={c.clase || undefined}>
                <span className="step">
                  {c.paso} {c.chip ? <span className={`chip ${c.chip[0]}`}>{c.chip[1]}</span> : null}
                </span>
                <p>{c.texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="fortalezas" className="sec" aria-labelledby="t-fortalezas">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">06</span>· Fortalezas
            </div>
            <h2 id="t-fortalezas">Lo que ya hace bien</h2>
          </div>
          {fortalezas.length ? (
            <div className="cells">
              {fortalezas.map((f, i) => (
                <article key={f.id} className="cell">
                  <span className="id">F-{String(i + 1).padStart(2, "0")}</span>
                  <h3>{textoDe(f)}</h3>
                  <p>{f.partes.evidencia}</p>
                  <span className="src">{sitioFecha ? `Sitio analizado el ${sitioFecha}` : "Datos públicos"}</span>
                </article>
              ))}
            </div>
          ) : (
            <p className="small">En esta revisión no marcamos fortalezas frente a su grupo.</p>
          )}
        </section>

        <section id="oportunidades" className="sec" aria-labelledby="t-oportunidades">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">07</span>· Oportunidades
            </div>
            <h2 id="t-oportunidades">
              Encontramos {ops.length} {ops.length === 1 ? "oportunidad" : "oportunidades"}
            </h2>
            <p className="intro">
              Van en orden por una regla pública: primero lo que afecta el contacto de quien ya lo encontró; después, lo que afecta cómo lo eligen; al final, lo técnico.
            </p>
          </div>
          <div className="ops">
            {visibles.map((h) => {
              const [clase, etiqueta] = PRIO[h.priority ?? 3];
              return (
                <article key={h.id} className="op" id={opId(h).toLowerCase()}>
                  <div className="op__head">
                    <span className="op__id">{opId(h)}</span>
                    <span className={`op__prio${clase ? ` ${clase}` : ""}`}>
                      <i></i>
                      {etiqueta}
                    </span>
                    <span className="chip">{h.partes.categoria}</span>
                    <span className="chip">{h.partes.certeza}</span>
                  </div>
                  <h3>{textoDe(h)}</h3>
                  <dl>
                    <div>
                      <dt>Evidencia</dt>
                      <dd>{h.partes.evidencia}</dd>
                    </div>
                    <div>
                      <dt>Por qué importa</dt>
                      <dd>{h.partes.porQue}</dd>
                    </div>
                    <div>
                      <dt>Oportunidad</dt>
                      <dd>{h.partes.oportunidad}</dd>
                    </div>
                    <div>
                      <dt>Acción posible</dt>
                      <dd>
                        {h.partes.accion}
                        <span className="who">
                          Quién: {h.partes.quien} · esfuerzo {h.partes.esfuerzo}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Qué no significa</dt>
                      <dd>{h.partes.noSignifica}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
          {anexo.length ? (
            <div className="notice">
              <span className="notice__k">Anexo · otras oportunidades</span>
              <ol>
                {anexo.map((h) => (
                  <li key={h.id}>
                    {opId(h)} · {textoDe(h)}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </section>

        <section className="sec" aria-labelledby="t-usted">
          <div className="notice notice--warn">
            <span className="notice__k" id="t-usted">
              Solo lo sabe usted
            </span>
            <ol>
              <li>¿Cuántos {persona}s nuevos llegan al mes, y cómo lo encontraron?</li>
              <li>¿Quién contesta el WhatsApp de su negocio, y en cuánto tiempo?</li>
              <li>¿Tiene acceso a las estadísticas de su página y al panel de su perfil de negocio?</li>
            </ol>
          </div>
        </section>

        <section id="plan" className="sec" aria-labelledby="t-plan">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">08</span>· Plan
            </div>
            <h2 id="t-plan">Qué podría hacerse, y quién puede hacerlo</h2>
            {plan["Esta semana"].length ? (
              <p className="intro">
                {plan["Esta semana"].length === 1 ? "La primera es" : `Las ${plan["Esta semana"].length} primeras son`} de esfuerzo bajo y{" "}
                {plan["Esta semana"].length === 1 ? "puede" : "pueden"} empezar esta semana.
              </p>
            ) : null}
          </div>
          <div>
            {(() => {
              let k = 0;
              return (["Esta semana", "Este mes", "Proyecto"] as const)
                .filter((p) => plan[p].length)
                .map((p) => (
                  <div key={p}>
                    <div className="horizon">{p}</div>
                    <ol className="steps">
                      {plan[p].map((x) => (
                        <li key={x.op}>
                          <span className="n">{String(++k).padStart(2, "0")}</span>
                          <span className="t">{x.accion}</span>
                          <span className="m">
                            {x.op} · {x.quien} · {x.esfuerzo}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ));
            })()}
          </div>
        </section>
      </main>

      <section id="propuesta" className="band" aria-labelledby="t-propuesta">
        <div className="wrap">
          <div className="kicker">
            <span className="n">09</span>· Propuesta
          </div>
          <h2 id="t-propuesta">Lo que {MARCA.empresa} podría hacer</h2>
          <ul className="dash">
            {(mfia.length ? mfia : ops.slice(0, 3)).map((h) => (
              <li key={h.id}>
                <b>{h.partes.accion}</b> <span className="ops-ref">{opId(h)}</span>
              </li>
            ))}
          </ul>
          <p style={{ maxWidth: "60ch" }}>
            {d.demoUrl ? "Preparamos una demo de su página con estos cambios." : "Podemos preparar una demo de su página con estos cambios."} Es una propuesta: nada se
            publica sin su autorización.
          </p>
          {d.demoUrl || wa ? (
            <div className="btns no-imprimir">
              {d.demoUrl ? (
                <a className="btn btn--primary" href={d.demoUrl} target="_blank" rel="noreferrer noopener">
                  Ver la demo de su página
                </a>
              ) : null}
              {wa ? (
                <a
                  className={`btn ${d.demoUrl ? "btn--secondary" : "btn--primary"}`}
                  href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola, vi el diagnóstico ${folio} de ${n.name}.`)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Escribir por WhatsApp
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className="wrap">
        <section id="metodo" className="sec" aria-labelledby="t-metodo">
          <div className="sec__head">
            <div className="kicker">
              <span className="n">10</span>· Método
            </div>
            <h2 id="t-metodo">De dónde sale cada dato</h2>
            <p className="intro">
              Los datos públicos salen del INEGI y de Overture Maps; lo que viene de su sitio conserva la fecha del análisis. Los hallazgos y el grupo de comparación quedaron
              fijos al aprobar. Este informe no usa datos de Google Maps.
            </p>
          </div>
          <table className="spec">
            <thead>
              <tr>
                <th>Fuente</th>
                <th>Qué aportó</th>
                <th>Cuándo</th>
              </tr>
            </thead>
            <tbody>
              {edDenue ? (
                <tr>
                  <td data-label="Fuente">INEGI, Directorio Estadístico Nacional de Unidades Económicas ({edDenue})</td>
                  <td data-label="Qué aportó">{Plural} a {km} km o menos y el registro de su negocio. Datos transformados por {MARCA.empresa}.</td>
                  <td data-label="Cuándo" className="when">
                    {edDenue.replace("DENUE ", "Edición ")}
                  </td>
                </tr>
              ) : null}
              {edOverture ? (
                <tr>
                  <td data-label="Fuente">Overture Maps Foundation, lugares</td>
                  <td data-label="Qué aportó">{edDenue ? "Sitio web y página de Facebook de los negocios cercanos" : `${Plural} cercanos, con su sitio web y página de Facebook`}</td>
                  <td data-label="Cuándo" className="when">
                    {edOverture.replace("Overture ", "Edición ")}
                  </td>
                </tr>
              ) : null}
              {s?.ok ? (
                <tr>
                  <td data-label="Fuente">Su sitio web, {s.paginas.length} páginas</td>
                  <td data-label="Qué aportó">Contacto, tratamientos, precios y medición</td>
                  <td data-label="Cuándo" className="when">
                    {sitioFecha}
                  </td>
                </tr>
              ) : null}
              {grupo.length ? (
                <tr>
                  <td data-label="Fuente">Portadas de los sitios del grupo</td>
                  <td data-label="Qué aportó">Los mismos factores, para comparar</td>
                  <td data-label="Cuándo" className="when">
                    {sitioFecha ?? fechaLarga(d.updatedAt)}
                  </td>
                </tr>
              ) : null}
              {!pasoOmitido("Render") ? (
                <tr>
                  <td data-label="Fuente">Navegador automatizado a 390×844</td>
                  <td data-label="Qué aportó">Captura y posición de los botones de contacto</td>
                  <td data-label="Cuándo" className="when">
                    {sitioFecha}
                  </td>
                </tr>
              ) : null}
              {!pasoOmitido("Velocidad") ? (
                <tr>
                  <td data-label="Fuente">PageSpeed Insights</td>
                  <td data-label="Qué aportó">Carga del contenido principal en un celular simulado</td>
                  <td data-label="Cuándo" className="when">
                    {sitioFecha}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
          <div className="two">
            <div className="notice">
              <span className="notice__k">Qué no pudimos ver</span>
              <ul className="dash" style={{ gap: 6 }}>
                {[
                  "Su lugar exacto en Google para cada persona que busca.",
                  "Sus calificaciones y reseñas en Google: este informe no usa datos de Google Maps.",
                  "Sus llamadas, mensajes, citas o ventas.",
                  ...(pasoOmitido("Render") ? ["Si el contacto se ve en la primera pantalla del celular."] : []),
                  ...(pasoOmitido("Velocidad") ? ["La velocidad de carga de su página en un celular."] : []),
                ].map((t) => (
                  <li key={t} style={{ fontSize: 15, lineHeight: "23px" }}>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <dl className="gloss">
              <div>
                <dt>Grupo de comparación</dt>
                <dd>
                  {Los} {g.plural} más {g.cercanos} a su negocio, dentro de {km} km, que publican su propio sitio web en los datos públicos.
                </dd>
              </div>
              <div>
                <dt>Prueba de laboratorio</dt>
                <dd>Una carga simulada en un celular y una red de referencia; sirve para comparar, no para medir visitas reales.</dd>
              </div>
              <div>
                <dt>Brecha y ventaja</dt>
                <dd>Diferencias frente a la mayoría del grupo. No se suman ni se convierten en una calificación.</dd>
              </div>
            </dl>
          </div>
          <div className="rules">
            <div>
              <b>Nada sin fuente</b>
              <span>Cada dato dice de dónde sale y cuándo se tomó.</span>
            </div>
            <div>
              <b>Hipótesis marcadas</b>
              <span>Lo inferido se distingue de lo medido.</span>
            </div>
            <div>
              <b>Revisado por una persona</b>
              <span>Ningún hallazgo se publica sin revisión.</span>
            </div>
          </div>
        </section>
      </div>

      <footer>
        <div className="wrap">
          <span>{MARCA.empresa} · {MARCA.lema} — {MARCA.ciudad} · {new Date(d.createdAt).getFullYear()}</span>
          <span className="mono">
            {folio} · método {d.methodVersion}
          </span>
          <span>
            <a href="/aviso-de-privacidad">Aviso de privacidad</a> · <a href="/terminos-y-condiciones">Términos y condiciones</a>
          </span>
          <a href="#contenido">Volver arriba ↑</a>
        </div>
      </footer>
    </>
  );
}
