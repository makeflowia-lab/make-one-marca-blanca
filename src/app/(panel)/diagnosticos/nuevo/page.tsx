import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { FormularioNuevo } from "@/features/diagnosticos/components/FormularioNuevo";
import { ListaRequisitos } from "@/features/diagnosticos/components/ListaRequisitos";
import { requisitosAnalisis } from "@/features/diagnosticos/requisitos";
import { llavePublica } from "@/features/proveedores/servicio";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";

export const metadata = { title: "Nuevo diagnóstico" };

export default async function NuevoDiagnostico() {
  const sesion = await exigirSesion();
  const [requisitos, llave, mapa] = await Promise.all([
    requisitosAnalisis(sesion.organizacionId),
    llavePublica(sesion.organizacionId, "carto_basemaps"),
    estadoPresupuestoMapa(sesion.organizacionId),
  ]);
  return (
    <section className="view" aria-labelledby="h-nuevo">
      <Encabezado kicker="02 · Nuevo diagnóstico" titulo="¿Qué negocio vamos a diagnosticar?" />
      <FormularioNuevo panel={<ListaRequisitos requisitos={requisitos} />} llave={llave} pausado={mapa.estado === "pausa"} />
    </section>
  );
}
