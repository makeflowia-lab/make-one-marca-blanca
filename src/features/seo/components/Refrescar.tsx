"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Mientras el análisis corre, la página se vuelve a pedir cada 3 s.
export function Refrescar({ activo }: { activo: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!activo) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [activo, router]);
  return null;
}
