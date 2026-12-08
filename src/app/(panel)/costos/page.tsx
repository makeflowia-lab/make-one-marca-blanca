import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { usoDelMes } from "@/features/costos/servicio";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";
import { BarraPresupuesto } from "@/features/mapa/components/BarraPresupuesto";

export const metadata = { title: "Costos y límites" };

// Topes verificados en la investigación (docs/investigacion). Si un proveedor cambia su precio,
// se corrige aquí y en el documento.
const TOPES = [
  { servicio: "Mapa de CARTO", tope: "1 millón de tiles al mes gratis para uso comercial; arriba, USD 500 al mes por 10 millones", fuente: "Términos de CARTO Basemaps, 29-sep-2026" },
  { servicio: "DENUE (INEGI)", tope: "Gratis; uso comercial permitido citando la fuente", fuente: "Términos de libre uso del INEGI" },
  { servicio: "Overture Maps Places", tope: "Gratis; licencias CDLA-Permissive-2.0, Apache-2.0 y CC0", fuente: "Overture Maps" },
  { servicio: "PageSpeed Insights", tope: "Sin costo; un proyecto de Google Cloud sin facturación no puede generar cargos", fuente: "Google" },
];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });

export default async function Costos() {
  const sesion = await exigirSesion();
  const [uso, mapa] = await Promise.all([usoDelMes(sesion.organizacionId), estadoPresupuestoMapa(sesion.organizacionId)]);
  const totalCosto = uso.reduce((a, u) => a + (u.costo ?? 0), 0);

  return (
    <section className="view" aria-labelledby="h-costos">
      <Encabezado kicker="01 · Tablero · Uso del mes" titulo="Costos y límites del mes">
        <a href="/api/descargas?seccion=costos" className="btn" download>
          Uso en Excel
        </a>
      </Encabezado>

      <div className="grid2">
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Uso registrado</span>
            <span className="muted">{usd.format(totalCosto)} estimados</span>
          </div>
          <div className="table-wrap">
            <table className="t" style={{ minWidth: 480 }}>
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th>Consulta</th>
                  <th className="num">Llamadas</th>
                  <th className="num">Costo estimado</th>
                </tr>
              </thead>
              <tbody>
                {uso.length === 0 ? (
                  <tr className="vacia">
                    <td colSpan={4} className="muted">
                      Sin llamadas a servicios externos este mes.
                    </td>
                  </tr>
                ) : (
                  uso.map((u) => (
                    <tr key={`${u.servicio}-${u.sku}`} className="vacia">
                      <td>{u.servicio}</td>
                      <td className="mono">{u.sku}</td>
                      <td className="num">{(u.llamadas ?? 0).toLocaleString("en-US")}</td>
                      <td className="num">{usd.format(u.costo ?? 0)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Freno del mapa</span>
          </div>
          <div className="panel__body">
            <BarraPresupuesto p={mapa} />
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <span className="panel__title">Topes y precios de cada fuente</span>
        </div>
        <div className="table-wrap">
          <table className="t" style={{ minWidth: 480 }}>
            <tbody>
              {TOPES.map((t) => (
                <tr key={t.servicio} className="vacia">
                  <td>{t.servicio}</td>
                  <td style={{ color: "var(--ink-2)" }}>{t.tope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
