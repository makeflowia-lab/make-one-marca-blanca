import { obtenerSesion } from "@/features/cuenta/sesion";
import { listarExpedientes } from "@/features/diagnosticos/servicio";
import { ETIQUETA_ESTADO, fecha, folio, textoSiguientePaso } from "@/features/diagnosticos/formato";
import { libro, respuestaExcel } from "@/features/descargas/excel";

// Excel de la cartera (solo operador): datos propios de la operación.
export async function GET() {
  const sesion = await obtenerSesion();
  if (!sesion) return new Response("Sin acceso", { status: 403 });
  const filas = await listarExpedientes(sesion.organizacionId, 5000);
  const xlsx = await libro(
    "Cartera",
    [
      { titulo: "Folio", ancho: 10 },
      { titulo: "Negocio", ancho: 36 },
      { titulo: "Ciudad", ancho: 20 },
      { titulo: "Búsqueda", ancho: 22 },
      { titulo: "Estado", ancho: 13 },
      { titulo: "Creado", ancho: 16 },
      { titulo: "Última apertura", ancho: 16 },
      { titulo: "Siguiente paso", ancho: 32 },
    ],
    filas.map((f) => [
      folio(f.folio),
      f.negocio,
      f.ciudad,
      f.busqueda,
      ETIQUETA_ESTADO[f.estado],
      fecha(f.creado),
      f.abierto ? fecha(f.abierto) : "",
      textoSiguientePaso(f.estado, f.siguientePaso, f.sitioWeb),
    ]),
  );
  return respuestaExcel(xlsx, `make-one-cartera-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
