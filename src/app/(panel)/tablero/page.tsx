import Link from "next/link";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { contarAbiertos, contarPorEstado, listarExpedientes } from "@/features/diagnosticos/servicio";
import { TablaExpedientes } from "@/features/diagnosticos/components/TablaExpedientes";
import { UsoDelMes } from "@/features/costos/components/UsoDelMes";
import { usoParaPanel } from "@/features/costos/servicio";
import { diaMexico } from "@/features/costos/uso";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";

export const metadata = { title: "Tablero" };

// México centro es UTC-6 todo el año desde 2022 (sin horario de verano).
function inicioDeMes(): Date {
  return new Date(`${diaMexico().slice(0, 7)}-01T00:00:00-06:00`);
}

export default async function Tablero() {
  const sesion = await exigirSesion();
  const desde = inicioDeMes();
  const [conteo, abiertos, recientes, mapa, uso] = await Promise.all([
    contarPorEstado(sesion.organizacionId, desde),
    contarAbiertos(sesion.organizacionId, desde),
    listarExpedientes(sesion.organizacionId, 8),
    estadoPresupuestoMapa(sesion.organizacionId),
    usoParaPanel(sesion.organizacionId),
  ]);
  const mes = new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: "America/Mexico_City" }).format(new Date());
  const total = Object.values(conteo).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <section className="view" aria-labelledby="h-tablero">
      <Encabezado kicker="01 · Tablero" titulo={`Diagnósticos de ${mes}`}>
        <Link href="/diagnosticos/nuevo" className="btn btn--primary">
          Nuevo diagnóstico
        </Link>
      </Encabezado>

      <div className="tally" role="list">
        <div role="listitem">
          <span className="v">{total}</span>
          <span className="l">diagnósticos este mes</span>
        </div>
        <div role="listitem">
          <span className="v">{conteo.en_revision ?? 0}</span>
          <span className="l">en revisión</span>
        </div>
        <div role="listitem">
          <span className="v">{conteo.publicado ?? 0}</span>
          <span className="l">publicados</span>
        </div>
        <div role="listitem">
          <span className="v">{abiertos}</span>
          <span className="l">abiertos por el dueño</span>
        </div>
      </div>

      <div className="grid2">
        <TablaExpedientes filas={recientes} />
        <UsoDelMes mapa={mapa} navegadorSegundosHoy={uso.navegadorSegundosHoy} modeloUsd={uso.modeloUsd} costoMes={uso.costoMes} />
      </div>
    </section>
  );
}
