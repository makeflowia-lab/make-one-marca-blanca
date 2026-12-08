import "../globals.css";
import "../prototipo.css";
import "../extras.css";
import { redirect } from "next/navigation";
import { ProveedorClerk } from "@/features/cuenta/ProveedorClerk";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { BarraLateral } from "@/features/panel/components/BarraLateral";
import { Portada } from "@/shared/components/Portada";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/sin-acceso");
  return (
    <ProveedorClerk>
      <Portada
        nombre="Make One"
        descriptor="Diagnóstico de captación digital"
        lema="Un negocio local a la vez: su evidencia, su competencia y sus oportunidades, en un informe listo para presentar."
      />
      <div className="app">
        <BarraLateral nombre={sesion.nombre ?? sesion.correo ?? "Sin nombre"} rol={sesion.rol} />
        <main className="main" id="contenido">
          {children}
        </main>
      </div>
    </ProveedorClerk>
  );
}
