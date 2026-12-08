"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CLASE_ESTADO, ETIQUETA_ESTADO, folio, textoAbierto, textoSiguientePaso, type EstadoDiagnostico } from "../formato";

type Fila = {
  id: string;
  folio: number;
  estado: EstadoDiagnostico;
  negocio: string;
  sitioWeb: string | null;
  abierto: Date | null;
  siguientePaso: string | null;
};

// Tabla "Expedientes recientes" del prototipo: la fila entera abre el expediente.
export function TablaExpedientes({ filas, titulo = "Expedientes recientes" }: { filas: Fila[]; titulo?: string }) {
  const router = useRouter();
  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">{titulo}</span>
        {filas.length ? <span className="muted">Clic en una fila para abrirla</span> : null}
      </div>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th>Folio</th>
              <th>Negocio</th>
              <th>Estado</th>
              <th>Abierto</th>
              <th>Siguiente paso</th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr className="vacia">
                <td colSpan={5} className="muted">
                  Todavía no hay expedientes.{" "}
                  <Link href="/diagnosticos/nuevo" className="link">
                    Nuevo diagnóstico
                  </Link>
                </td>
              </tr>
            ) : (
              filas.map((f) => (
                <tr key={f.id} onClick={() => router.push(`/expedientes/${f.id}`)}>
                  <td className="mono">
                    <Link href={`/expedientes/${f.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                      {folio(f.folio)}
                    </Link>
                  </td>
                  <td>{f.negocio}</td>
                  <td>
                    <span className={CLASE_ESTADO[f.estado]}>{ETIQUETA_ESTADO[f.estado]}</span>
                  </td>
                  <td className={f.abierto ? "num" : undefined}>{textoAbierto(f.estado, f.abierto)}</td>
                  <td>{textoSiguientePaso(f.estado, f.siguientePaso, f.sitioWeb)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
