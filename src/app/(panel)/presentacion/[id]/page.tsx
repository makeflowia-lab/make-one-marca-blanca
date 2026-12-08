import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { cargarExpediente, textoDe } from "@/features/diagnosticos/expediente";
import { folio } from "@/features/diagnosticos/formato";
import { llavePublica } from "@/features/proveedores/servicio";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";
import { Sala, type PasoSala } from "@/features/presentacion/components/Sala";
import type { SitioComparado } from "@/features/analisis/reglas";

export const metadata = { title: "Modo presentación" };

const distancia = (m: number | null) => (m === null ? "" : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
const fecha = (iso: string) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" }).format(new Date(iso)).replace(".", "");

// Hechos de un negocio del grupo, sin adjetivos (lo que ve la cámara en cada paso).
function hechos(s: SitioComparado): string {
  const h = s.sitio;
  if (!h?.ok) return "No publica un sitio que podamos leer.";
  const partes = [
    h.whatsapp.enlaces ? "tiene WhatsApp directo" : "no tiene WhatsApp directo",
    h.reserva ? `agenda en línea con ${h.reserva.proveedor}` : null,
    h.telefonoClicable ? "teléfono clicable" : null,
    h.tratamientos.paginas.length ? `${h.tratamientos.paginas.length} páginas de tratamientos` : null,
    typeof s.lcpMs === "number" ? `carga en ${(s.lcpMs / 1000).toFixed(1)} s` : null,
  ].filter(Boolean);
  const t = partes.join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1) + ".";
}

export default async function PresentacionExpediente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sesion = await exigirSesion();
  const e = await cargarExpediente({ organizacionId: sesion.organizacionId, id });
  if (!e) notFound();
  const { d, n } = e;
  const [llave, mapa] = await Promise.all([llavePublica(sesion.organizacionId, "carto_basemaps"), estadoPresupuestoMapa(sesion.organizacionId)]);
  const km = d.radiusM / 1000;
  const edDenue = (d.analysis.ediciones ?? []).find((x) => x.startsWith("DENUE")) ?? "DENUE";
  const sitioFecha = e.negocio.sitio?.leidoEn ? `Sitio analizado el ${fecha(e.negocio.sitio.leidoEn)}` : "Datos públicos";
  const grupo = e.competidores.filter((c) => !c.excluded && c.letra && c.lat !== null && c.lng !== null);

  const puntos = [
    ...(n.lat !== null && n.lng !== null ? [{ clave: "negocio", nombre: n.name, detalle: "su negocio", lat: n.lat, lng: n.lng, mio: true }] : []),
    ...grupo.map((c) => ({ clave: c.letra!, nombre: c.name, detalle: distancia(c.distanceM), lat: c.lat!, lng: c.lng! })),
  ];

  // Zoom de partida para el paso del radio; el mapa lo ajusta al alto real del escenario (encuadrarRadio).
  const zoomRadio = n.lat !== null ? Math.log2((156543 * Math.cos((n.lat * Math.PI) / 180) * 500) / (2 * d.radiusM)) : 13;
  const principal = e.oportunidades.find((h) => h.status === "aprobado") ?? e.oportunidades[0];
  const pasos: PasoSala[] =
    n.lat !== null && n.lng !== null && e.comparacion
      ? [
          {
            k: `01 · ${n.city ?? "La zona"}`,
            p: d.analysis.conteoRadio !== null && d.analysis.conteoRadio !== undefined ? `${d.analysis.conteoRadio} ${e.giro.plural} operan a ${km} km o menos de su negocio.` : "Así se ve la zona de su negocio.",
            s: d.analysis.fuenteConteo === "Overture" ? "Overture Maps" : `INEGI · ${edDenue}`,
            camara: { lat: n.lat, lng: n.lng, zoom: 11.8, pitch: 0, bearing: 0, duracion: 2500 },
            enfoque: "negocio",
          },
          {
            k: "02 · Su negocio",
            p: principal ? textoDe(principal) : hechos(e.negocio),
            s: sitioFecha,
            camara: { lat: n.lat, lng: n.lng, zoom: 16.3, pitch: 58, bearing: -20, duracion: 4000 },
            enfoque: "negocio",
          },
          ...grupo.slice(0, 4).map((c, i) => ({
            k: `${String(i + 3).padStart(2, "0")} · Negocio ${c.letra}`,
            p: `${c.name}, a ${distancia(c.distanceM)}. ${hechos(e.grupo.find((g) => g.clave === c.letra) ?? { clave: "", nombre: "", sitio: null })}`,
            s: sitioFecha,
            camara: { lat: c.lat!, lng: c.lng!, zoom: 16.4, pitch: 55, bearing: -20 + (i + 1) * 25, duracion: 3500 },
            enfoque: c.letra,
          })),
          {
            k: `${String(Math.min(grupo.length, 4) + 3).padStart(2, "0")} · Radio de ${km} km`,
            p: `Estos son ${e.giro.los} ${e.giro.plural} más ${e.giro.cercanos} que publican su propio sitio web: su grupo de comparación.`,
            s: "INEGI y Overture Maps",
            camara: { lat: n.lat, lng: n.lng, zoom: zoomRadio, pitch: 35, bearing: 0, duracion: 3500, encuadrarRadio: true },
          },
        ]
      : [];

  return (
    <section className="view" aria-labelledby="h-pres">
      <Encabezado kicker="04 · Modo presentación" titulo={`${n.name}, para la reunión`}>
        <Link href={`/expedientes/${d.id}`} className="btn">
          Volver al expediente
        </Link>
      </Encabezado>
      <Sala
        folio={folio(d.folio)}
        pasos={pasos}
        mensaje={n.lat === null ? "El negocio se capturó a mano: el recorrido necesita su ubicación en los datos abiertos." : "El recorrido se arma cuando termine el análisis."}
        puntos={puntos}
        radioM={d.radiusM}
        llave={llave}
        pausado={mapa.estado === "pausa"}
      />
      <p className="muted">Cada paso mueve la cámara del mapa en vivo (flechas del teclado para avanzar). Se presenta en la reunión; no se exporta como video.</p>
    </section>
  );
}
