import "server-only";
import type { cargarExpediente } from "@/features/diagnosticos/expediente";
import { claveLugar, negociosDelEntorno } from "@/features/mapa/entorno";
import type { Punto } from "@/features/mapa/components/MapaZona";
import type { LugarDelGrupo, NegocioCercano } from "./components/OjoDeDios";

type Expediente = NonNullable<Awaited<ReturnType<typeof cargarExpediente>>>;

const distancia = (m: number | null) => (m === null ? "" : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

// Lo que necesita la pestaña "Mi ubicación": el negocio y su grupo (con su enlace para analizarlos),
// y el entorno del giro hasta 12 km para explorar por anillos.
export async function datosMiUbicacion(organizacionId: string, e: Expediente) {
  const { d, n } = e;
  const competidores = e.competidores.filter((c) => !c.excluded && c.lat !== null && c.lng !== null);
  const puntos: Punto[] = [
    ...(n.lat !== null && n.lng !== null ? [{ clave: "negocio", nombre: n.name, detalle: "su negocio", lat: n.lat, lng: n.lng, mio: true }] : []),
    ...competidores.map((c) => {
      const id = claveLugar(c.openDataSource, c.openDataId);
      return { clave: c.letra ?? "·", nombre: c.name, detalle: distancia(c.distanceM), lat: c.lat!, lng: c.lng!, ...(id ? { enlace: { texto: "", id } } : {}) };
    }),
  ];

  let entorno: NegocioCercano[] = [];
  let recortado = false;
  let grupoLugares: LugarDelGrupo[] = [];
  if (n.lat !== null && n.lng !== null) {
    const r = await negociosDelEntorno(organizacionId, {
      lat: n.lat,
      lng: n.lng,
      name: n.name,
      website: n.website,
      openDataSource: n.openDataSource,
      openDataId: n.openDataId,
      familia: n.vertical,
    });
    entorno = r.negocios;
    recortado = r.recortado;
    grupoLugares = competidores.flatMap((c) => {
      const id = claveLugar(c.openDataSource, c.openDataId);
      return id ? [{ id, nombre: c.name, lat: c.lat!, lng: c.lng!, expediente: r.analizados.get(id) ?? null }] : [];
    });
  }

  return {
    puntos,
    entorno,
    recortado,
    grupoLugares,
    analizado: Boolean(d.analysis.terminado),
    editable: d.status === "borrador" || d.status === "en_revision",
  };
}
