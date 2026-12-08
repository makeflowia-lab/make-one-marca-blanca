import { redirect } from "next/navigation";
import { z } from "zod";
import { unirseConAccesoAbierto } from "@/features/cuenta/sesion";

export const metadata = { title: "Unirse al equipo" };

// Enlace de acceso abierto de UNA organización (1-nov-2026): solo mete a la persona en esa organización y
// solo mientras su acceso esté abierto. Sin acceso abierto, o con un enlace inválido, va a /sin-acceso.
export default async function Unirse({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  if (!z.uuid().safeParse(org).success) redirect("/sin-acceso");
  const entro = await unirseConAccesoAbierto(org);
  redirect(entro ? "/tablero" : "/sin-acceso");
}
