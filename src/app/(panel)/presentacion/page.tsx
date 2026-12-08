import { redirect } from "next/navigation";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { listarExpedientes } from "@/features/diagnosticos/servicio";
import { Sala } from "@/features/presentacion/components/Sala";

export const metadata = { title: "Modo presentación" };

// "04 · Modo presentación" abre la presentación del expediente más reciente.
export default async function Presentacion() {
  const sesion = await exigirSesion();
  const [ultimo] = await listarExpedientes(sesion.organizacionId, 1);
  if (ultimo) redirect(`/presentacion/${ultimo.id}`);
  return (
    <section className="view" aria-labelledby="h-pres">
      <Encabezado kicker="04 · Modo presentación" titulo="Todavía no hay nada que presentar" />
      <Sala pasos={[]} mensaje="Crea un diagnóstico para presentar su recorrido." />
    </section>
  );
}
