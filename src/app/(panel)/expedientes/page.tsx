import Link from "next/link";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { listarExpedientes } from "@/features/diagnosticos/servicio";
import { TablaExpedientes } from "@/features/diagnosticos/components/TablaExpedientes";

export const metadata = { title: "Expedientes" };

export default async function Expedientes() {
  const sesion = await exigirSesion();
  const filas = await listarExpedientes(sesion.organizacionId, 200);
  return (
    <section className="view" aria-labelledby="h-expedientes">
      <Encabezado kicker="03 · Expediente" titulo="Todos los expedientes">
        <a href="/api/descargas?seccion=expedientes" className="btn" download>
          Expedientes en Excel
        </a>
        <a href="/api/descargas?seccion=hallazgos" className="btn" download>
          Hallazgos en Excel
        </a>
        <a href="/api/descargas?seccion=notas" className="btn" download>
          Conversaciones en Excel
        </a>
        <Link href="/diagnosticos/nuevo" className="btn btn--primary">
          Nuevo diagnóstico
        </Link>
      </Encabezado>
      <TablaExpedientes filas={filas} titulo="Expedientes" />
    </section>
  );
}
