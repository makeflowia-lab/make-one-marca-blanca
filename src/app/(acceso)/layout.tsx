import "../globals.css";
import "../prototipo.css";
import "../extras.css";
import { ProveedorClerk } from "@/features/cuenta/ProveedorClerk";
import { Portada } from "@/shared/components/Portada";

export default function AccesoLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProveedorClerk>
      <Portada
        nombre="Make One"
        descriptor="Diagnóstico de captación digital"
        lema="Un negocio local a la vez: su evidencia, su competencia y sus oportunidades, en un informe listo para presentar."
      />
      {children}
    </ProveedorClerk>
  );
}
