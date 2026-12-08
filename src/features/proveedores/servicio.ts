import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { cifrar, descifrar } from "@/shared/lib/cifrado";
import { PROVEEDORES, proveedorPorId } from "./catalogo";

export type EstadoProveedor = {
  id: string;
  configurado: boolean;
  pistas: Record<string, string>;
  actualizado: Date | null;
  ultimaPrueba: { fecha: Date; ok: boolean; mensaje: string | null } | null;
};

// El contexto ata cada secreto a su organización y proveedor (ver cifrado.ts).
const contexto = (organizacionId: string, proveedorId: string) => `${organizacionId}:${proveedorId}`;

// Estado para pintar Configuración: nunca incluye secretos, solo pistas.
export async function estadoProveedores(organizacionId: string): Promise<EstadoProveedor[]> {
  const filas = await db
    .select()
    .from(schema.providerCredentials)
    .where(eq(schema.providerCredentials.organizationId, organizacionId));
  const porId = new Map(filas.map((f) => [f.provider, f]));
  return PROVEEDORES.map((p) => {
    const f = porId.get(p.id);
    return {
      id: p.id,
      configurado: Boolean(f),
      pistas: f?.hints ?? {},
      actualizado: f?.updatedAt ?? null,
      ultimaPrueba: f?.lastTestAt ? { fecha: f.lastTestAt, ok: Boolean(f.lastTestOk), mensaje: f.lastTestMessage } : null,
    };
  });
}

// Valores en claro de un proveedor, para usarlos en el servidor. null = no configurado.
export async function leerCredencial(organizacionId: string, proveedorId: string): Promise<Record<string, string> | null> {
  const [f] = await db
    .select()
    .from(schema.providerCredentials)
    .where(and(eq(schema.providerCredentials.organizationId, organizacionId), eq(schema.providerCredentials.provider, proveedorId)))
    .limit(1);
  if (!f) return null;
  return JSON.parse(descifrar(f.secretCiphertext, contexto(organizacionId, proveedorId)));
}

// Llaves que por naturaleza viajan al navegador (mapas). Se niega para las de servidor.
export async function llavePublica(organizacionId: string, proveedorId: string): Promise<string | null> {
  if (proveedorPorId(proveedorId)?.exposicion !== "publica") {
    throw new Error(`La llave de ${proveedorId} es de servidor y no se manda al navegador.`);
  }
  return (await leerCredencial(organizacionId, proveedorId))?.apiKey ?? null;
}

function pista(valor: string, secreto: boolean): string {
  if (!secreto) return valor;
  return valor.length <= 8 ? "••••" : `••••${valor.slice(-4)}`;
}

export async function guardarCredencial(
  organizacionId: string,
  miembroId: string,
  proveedorId: string,
  valores: Record<string, string>,
) {
  const proveedor = proveedorPorId(proveedorId);
  if (!proveedor) throw new Error("Proveedor desconocido.");
  const pistas: Record<string, string> = {};
  for (const campo of proveedor.campos) {
    const v = valores[campo.clave];
    if (v) pistas[campo.clave] = pista(v, campo.secreto);
  }
  const secretCiphertext = cifrar(JSON.stringify(valores), contexto(organizacionId, proveedorId));
  const t = schema.providerCredentials;
  await db
    .insert(t)
    .values({ organizationId: organizacionId, provider: proveedorId, secretCiphertext, hints: pistas, updatedBy: miembroId })
    .onConflictDoUpdate({
      target: [t.organizationId, t.provider],
      set: {
        secretCiphertext,
        hints: pistas,
        updatedBy: miembroId,
        updatedAt: new Date(),
        lastTestAt: null,
        lastTestOk: null,
        lastTestMessage: null,
      },
    });
}

export async function registrarPrueba(organizacionId: string, proveedorId: string, ok: boolean, mensaje: string) {
  const t = schema.providerCredentials;
  await db
    .update(t)
    .set({ lastTestAt: new Date(), lastTestOk: ok, lastTestMessage: mensaje })
    .where(and(eq(t.organizationId, organizacionId), eq(t.provider, proveedorId)));
}

export async function borrarCredencial(organizacionId: string, proveedorId: string) {
  const t = schema.providerCredentials;
  await db.delete(t).where(and(eq(t.organizationId, organizacionId), eq(t.provider, proveedorId)));
}
