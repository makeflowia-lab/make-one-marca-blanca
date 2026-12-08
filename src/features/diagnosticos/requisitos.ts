import "server-only";
import { estadoProveedores } from "@/features/proveedores/servicio";
import { resumenDatosAbiertos } from "@/features/datos-abiertos/servicio";

// opcional: el paso se omite sin su llave, pero el análisis corre igual.
export type Requisito = { paso: string; listo: boolean; falta?: string; opcional?: boolean };

// Los pasos del panel "Análisis en curso" (mismos que el prototipo, con fuentes sin Google) y qué
// necesita cada uno para poder correr. El sitio se lee directo y las reglas son código: no piden llave.
export async function requisitosAnalisis(organizacionId: string): Promise<Requisito[]> {
  const [proveedores, datos] = await Promise.all([estadoProveedores(organizacionId), resumenDatosAbiertos()]);
  const hay = (id: string) => proveedores.some((p) => p.id === id && p.configurado);
  const fuentes = new Set(datos.filter((d) => d.total > 0).map((d) => d.fuente));

  return [
    { paso: "Ubicación en DENUE y Overture", listo: fuentes.has("denue") || fuentes.has("overture"), falta: "datos abiertos" },
    { paso: "Grupo de comparación a 3 km", listo: fuentes.has("denue") || fuentes.has("overture"), falta: "datos abiertos" },
    { paso: "Sitio del negocio", listo: true },
    { paso: "Render móvil y posición de botones", listo: hay("cloudflare_browser_run"), falta: "Cloudflare", opcional: true },
    { paso: "Velocidad en celular (PageSpeed)", listo: hay("google_pagespeed"), falta: "PageSpeed", opcional: true },
    { paso: "Reglas y redacción de hallazgos", listo: true },
  ];
}
