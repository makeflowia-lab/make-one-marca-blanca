"use client";

import { useEffect } from "react";

// Con ?imprimir=1 abre el diálogo de impresión ("Guardar como PDF") al cargar.
export function ImprimirAlAbrir({ activo }: { activo: boolean }) {
  useEffect(() => {
    if (activo) setTimeout(() => window.print(), 600);
  }, [activo]);
  return null;
}

export function BotonImprimir({ children }: { children: React.ReactNode }) {
  return (
    <a
      href="#imprimir"
      onClick={(e) => {
        e.preventDefault();
        window.print();
      }}
    >
      {children}
    </a>
  );
}
