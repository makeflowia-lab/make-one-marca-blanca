import "../informe/informe.css";
import "../informe/base.css";
import Link from "next/link";
import { MARCA } from "@/config/marca";

// Aviso de privacidad y términos y condiciones (kit legal, 27-oct-2026). Son públicos (src/proxy.ts):
// deben leerse sin iniciar sesión, también desde el informe que recibe el dueño de un negocio. Usan
// los estilos del informe público tal como ya están (informe.css y base.css, sin tocarlos), así que
// no cambian nada del diseño aprobado; sólo se suman como páginas nuevas.
export default function MarcoLegal({ children }: { children: React.ReactNode }) {
  return (
    <div className="informe">
      <a className="skip" href="#contenido">
        Ir al contenido
      </a>
      <header className="topbar">
        <div className="wrap topbar__in">
          <div className="brand" aria-label={`Make One, de ${MARCA.empresa}`}>
            <span className="brand__name">Make One</span>
            <span className="brand__desc">{MARCA.empresa}</span>
          </div>
          <div className="topbar__meta">
            <span className="label">Información legal</span>
          </div>
        </div>
      </header>
      <main id="contenido" className="wrap">
        {children}
      </main>
      <footer>
        <div className="wrap">
          <span>{MARCA.empresa} · {MARCA.ciudad}</span>
          <span>
            <Link href="/aviso-de-privacidad">Aviso de privacidad</Link> · <Link href="/terminos-y-condiciones">Términos y condiciones</Link>
          </span>
          <Link href="/entrar">Entrar a Make One</Link>
        </div>
      </footer>
    </div>
  );
}
