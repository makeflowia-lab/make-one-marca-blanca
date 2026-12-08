"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { MARCA } from "@/config/marca";

// Las cuatro secciones del prototipo aprobado, con su numeración, más "05 · Análisis SEO" que pidió el dueño.
const SECCIONES = [
  { href: "/tablero", etiqueta: "Tablero", activa: (r: string) => r === "/tablero" || r === "/costos" },
  { href: "/diagnosticos/nuevo", etiqueta: "Nuevo diagnóstico", activa: (r: string) => r.startsWith("/diagnosticos") },
  { href: "/expedientes", etiqueta: "Expediente", activa: (r: string) => r.startsWith("/expedientes") },
  { href: "/presentacion", etiqueta: "Modo presentación", activa: (r: string) => r.startsWith("/presentacion") },
  // Agregado por el dueño (1-oct-2026) al diseño aprobado.
  { href: "/seo", etiqueta: "Análisis SEO", activa: (r: string) => r.startsWith("/seo") },
];

export function BarraLateral({ nombre, rol }: { nombre: string; rol: "dueno" | "operador" }) {
  const ruta = usePathname();
  const enConfig = ruta.startsWith("/configuracion");
  return (
    <aside className="side">
      <div className="flex items-start justify-between gap-3">
        <Link href="/tablero" className="brand" style={{ textDecoration: "none", color: "inherit" }}>
          <b>Make One</b>
          <span>{MARCA.empresa}</span>
        </Link>
        <div className="flex items-center gap-3 md:hidden">
          <Link href="/configuracion" className="side__cfg" aria-current={enConfig ? "page" : undefined}>
            Configuración
          </Link>
          <UserButton />
        </div>
      </div>
      <nav className="nav" aria-label="Secciones">
        {SECCIONES.map((s, i) => (
          <Link key={s.href} href={s.href} aria-current={s.activa(ruta) ? "page" : undefined}>
            <span className="n">{String(i + 1).padStart(2, "0")}</span>
            {s.etiqueta}
          </Link>
        ))}
      </nav>
      <div className="side__foot">
        <span>
          {nombre} · {rol === "dueno" ? "dueño" : "operador"}
        </span>
        <Link href="/configuracion" className="side__cfg" aria-current={enConfig ? "page" : undefined}>
          Configuración
        </Link>
        <div className="mt-2">
          <UserButton />
        </div>
      </div>
    </aside>
  );
}
