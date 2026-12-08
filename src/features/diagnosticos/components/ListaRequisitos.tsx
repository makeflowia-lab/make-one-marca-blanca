import Link from "next/link";
import type { Requisito } from "../requisitos";

// Panel "Análisis en curso" del prototipo. Mientras el motor no corre, cada paso dice si ya tiene lo
// que necesita o qué falta, con enlace a Configuración. Los opcionales se omiten sin frenar el análisis.
export function ListaRequisitos({ requisitos, folio }: { requisitos: Requisito[]; folio?: string }) {
  return (
    <div className="panel">
      <div className="panel__head">
        <span className="panel__title">Análisis en curso</span>
        {folio ? <span className="mono muted">{folio}</span> : null}
      </div>
      <div className="panel__body">
        <ol className="steps">
          {requisitos.map((r) => (
            <li key={r.paso} className={r.listo ? undefined : "wait"}>
              <i />
              <span>{r.paso}</span>
              {r.listo ? (
                <span className="t">en espera</span>
              ) : (
                <Link
                  href="/configuracion"
                  className="t"
                  style={r.opcional ? undefined : { color: "var(--warn-text)" }}
                  title={r.opcional ? `Opcional: sin la llave de ${r.falta} este paso se omite y lo demás se analiza igual.` : `Falta: ${r.falta}. Se configura en Configuración.`}
                >
                  {r.opcional ? `opcional · sin ${r.falta}` : `falta ${r.falta}`}
                </Link>
              )}
            </li>
          ))}
        </ol>
        <p className="muted">Pasos reales con su hora. Si uno falla, se reintenta sin repetir los anteriores. Los opcionales se omiten sin su llave; lo demás se analiza igual.</p>
      </div>
    </div>
  );
}
