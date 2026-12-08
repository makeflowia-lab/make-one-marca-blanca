import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db, schema, sqlNeon } from "@/db";
import { guardarCredencial, leerCredencial } from "@/features/proveedores/servicio";
import { MARCA } from "@/config/marca";

export type Sesion = {
  miembroId: string;
  organizacionId: string;
  rol: "dueno" | "operador";
  nombre: string | null;
  correo: string | null;
  // Entró con el acceso abierto, sin invitación (membresía open_access).
  accesoAbierto: boolean;
};

// Varias organizaciones (1-nov-2026). Antes solo existía una: se fundaba si no había ninguna y las
// invitaciones y el acceso abierto metían a la persona en «la primera» (ORDER BY created_at LIMIT 1).
// Ahora cada cliente funda la suya e invita dentro de ella:
// - Quien ya es miembro entra a su organización (una por cuenta de Clerk: índice único en memberships).
// - Con invitación pendiente entra a la organización que lo invitó; si lo invitaron de varias, elige en
//   /sin-acceso (nunca se elige «la primera» por él).
// - El acceso abierto ya no mete a nadie en una organización cualquiera: solo vale el enlace /unirse/<id> de
//   esa organización mientras su acceso esté abierto.
// - Los correos del dueño (CORREOS_DUENO) entran al equipo de tu empresa (el de FUNDADOR_CORREO) como dueños.
// - Cualquier otra persona funda su propia organización vacía solo si su correo está en CORREOS_PERMITIDOS
//   (candado). Sin la variable, la lista son los correos del dueño (que ya entran a tu empresa), así que
//   nadie más funda; vacía = nadie. «*» = cualquier correo verificado (cuando decidas abrir la app a clientes).

// Correos del dueño (.env.local → CORREOS_DUENO, separados por coma). Sin la variable: solo FUNDADOR_CORREO.
const CORREOS_DUENO = (process.env.CORREOS_DUENO ?? process.env.FUNDADOR_CORREO ?? "")
  .split(/[\s,;]+/)
  .map((c) => c.trim().toLowerCase())
  .filter(Boolean);

function correosPermitidos(): string[] {
  const valor = process.env.CORREOS_PERMITIDOS;
  if (valor === undefined) return CORREOS_DUENO;
  return valor
    .split(/[\s,;]+/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
}

export function puedeFundar(correo: string): boolean {
  const lista = correosPermitidos();
  return lista.includes("*") || lista.includes(correo.toLowerCase());
}

function correoFundador(): string {
  const fundador = process.env.FUNDADOR_CORREO?.trim().toLowerCase();
  if (!fundador) throw new Error("Falta FUNDADOR_CORREO en .env.local: el correo del dueño que funda Make One.");
  return fundador;
}

function leerMiembro(clerkUserId: string) {
  return db
    .select({ m: schema.memberships, ajustes: schema.organizations.settings })
    .from(schema.memberships)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.memberships.organizationId))
    .where(eq(schema.memberships.clerkUserId, clerkUserId))
    .limit(1);
}

async function buscarMiembro(clerkUserId: string): Promise<Sesion | null> {
  let [fila] = await leerMiembro(clerkUserId);
  // El acceso abierto tiene fecha de cierre: la primera visita después de esa fecha lo cierra, y quien
  // había entrado sin invitación (puede ser esta misma cuenta) ya no está en el equipo.
  const hasta = fila ? Date.parse(fila.ajustes.accesoAbiertoHasta ?? "") : NaN;
  if (fila && hasta <= Date.now()) {
    await cerrarAccesoAbierto(fila.m.organizationId);
    [fila] = await leerMiembro(clerkUserId);
  }
  if (!fila) return null;
  const { m } = fila;
  return { miembroId: m.id, organizacionId: m.organizationId, rol: m.role, nombre: m.name, correo: m.email, accesoAbierto: m.openAccess };
}

// Cierre del acceso abierto: salen los operadores que entraron sin invitación y se borra la fecha,
// así Make One vuelve a pedir invitación. Los expedientes que crearon se quedan en el equipo.
async function cerrarAccesoAbierto(organizacionId: string) {
  await sqlNeon.transaction([
    sqlNeon`
      DELETE FROM make_one.memberships m USING make_one.organizations o
      WHERE o.id = ${organizacionId} AND m.organization_id = o.id AND m.open_access
        AND (o.settings->>'accesoAbiertoHasta')::timestamptz <= now()`,
    sqlNeon`
      UPDATE make_one.organizations SET settings = settings - 'accesoAbiertoHasta'
      WHERE id = ${organizacionId} AND (settings->>'accesoAbiertoHasta')::timestamptz <= now()`,
  ]);
}

type Usuario = { clerkUserId: string; correo: string; nombre: string | null };

// Usuario de Clerk con correo principal verificado (sin él, nadie entra ni funda).
async function usuarioVerificado(clerkUserId: string): Promise<Usuario | null> {
  const usuario = await currentUser();
  const principal = usuario?.primaryEmailAddress;
  if (!principal || principal.verification?.status !== "verified") return null;
  const nombre = [usuario?.firstName, usuario?.lastName].filter(Boolean).join(" ") || null;
  return { clerkUserId, correo: principal.emailAddress.toLowerCase(), nombre };
}

// Primer ingreso de todos: si todavía no existe ninguna organización, el correo de FUNDADOR_CORREO funda
// la de tu empresa. El candado de sesión evita que dos peticiones simultáneas creen dos.
async function fundarEmpresa(u: Usuario): Promise<void> {
  if (u.correo !== correoFundador()) return;
  await sqlNeon.transaction([
    sqlNeon`SELECT pg_advisory_xact_lock(hashtext('make_one:fundacion'))`,
    sqlNeon`
      WITH org AS (
        INSERT INTO make_one.organizations (name)
        SELECT ${MARCA.empresa}::text
        WHERE NOT EXISTS (SELECT 1 FROM make_one.organizations)
        RETURNING id
      )
      INSERT INTO make_one.memberships (organization_id, clerk_user_id, email, name, role)
      SELECT id, ${u.clerkUserId}, ${u.correo}, ${u.nombre}, 'dueno' FROM org
      ON CONFLICT (clerk_user_id) DO NOTHING`,
  ]);
}

// Invitaciones pendientes de este correo, con el nombre de la organización (para elegir si hay varias).
export async function invitacionesPendientes(correo: string) {
  return (await sqlNeon`
    SELECT i.id, i.organization_id AS "organizacionId", o.name AS organizacion, i.role AS rol
    FROM make_one.invitations i JOIN make_one.organizations o ON o.id = i.organization_id
    WHERE lower(i.email) = ${correo} AND i.accepted_at IS NULL
    ORDER BY o.name`) as { id: string; organizacionId: string; organizacion: string; rol: "dueno" | "operador" }[];
}

// Acepta UNA invitación concreta (la de su organización) y solo esa queda marcada como aceptada.
export async function aceptarInvitacion(u: Usuario, invitacionId: string): Promise<void> {
  await sqlNeon.transaction([
    sqlNeon`
      INSERT INTO make_one.memberships (organization_id, clerk_user_id, email, name, role)
      SELECT organization_id, ${u.clerkUserId}, ${u.correo}, ${u.nombre}, role FROM make_one.invitations
      WHERE id = ${invitacionId} AND lower(email) = ${u.correo} AND accepted_at IS NULL
      ON CONFLICT (clerk_user_id) DO NOTHING`,
    sqlNeon`
      UPDATE make_one.invitations AS inv SET accepted_at = now()
      WHERE inv.id = ${invitacionId} AND lower(inv.email) = ${u.correo} AND inv.accepted_at IS NULL
        AND EXISTS (SELECT 1 FROM make_one.memberships m
                    WHERE m.clerk_user_id = ${u.clerkUserId} AND m.organization_id = inv.organization_id)`,
  ]);
}

// Los correos del dueño entran como dueños al equipo de tu empresa (la organización de FUNDADOR_CORREO).
async function entrarComoDueno(u: Usuario): Promise<void> {
  if (!CORREOS_DUENO.includes(u.correo)) return;
  const fundador = correoFundador();
  await sqlNeon`
    INSERT INTO make_one.memberships (organization_id, clerk_user_id, email, name, role)
    SELECT m.organization_id, ${u.clerkUserId}, ${u.correo}, ${u.nombre}, 'dueno'
    FROM make_one.memberships m
    WHERE lower(m.email) = ${fundador} AND m.role = 'dueno'
    ON CONFLICT (clerk_user_id) DO NOTHING`;
}

// Un cliente nuevo (correo en CORREOS_PERMITIDOS) funda su propia organización vacía y queda como dueño.
async function fundarPropia(u: Usuario): Promise<void> {
  if (!puedeFundar(u.correo)) return;
  const nombre = `Equipo de ${u.nombre ?? u.correo}`.slice(0, 120);
  await sqlNeon.transaction([
    sqlNeon`SELECT pg_advisory_xact_lock(hashtext('make_one:fundacion:' || ${u.clerkUserId}))`,
    sqlNeon`
      WITH org AS (
        INSERT INTO make_one.organizations (name)
        SELECT ${nombre}
        WHERE NOT EXISTS (SELECT 1 FROM make_one.memberships WHERE clerk_user_id = ${u.clerkUserId})
        RETURNING id
      )
      INSERT INTO make_one.memberships (organization_id, clerk_user_id, email, name, role)
      SELECT id, ${u.clerkUserId}, ${u.correo}, ${u.nombre}, 'dueno' FROM org
      ON CONFLICT (clerk_user_id) DO NOTHING`,
  ]);
}

// Llaves que el dueño dejó en .env.local antes de fundar: se guardan cifradas en Configuración
// al fundar tu empresa, para que no tenga que volver a pegarlas. Las demás organizaciones pegan las suyas.
const LLAVES_INICIALES = [{ variable: "CARTO_API_KEY", proveedor: "carto_basemaps", campo: "apiKey" }];

async function sembrarLlavesIniciales(sesion: Sesion) {
  for (const { variable, proveedor, campo } of LLAVES_INICIALES) {
    const valor = process.env[variable]?.trim();
    if (!valor || (await leerCredencial(sesion.organizacionId, proveedor))) continue;
    await guardarCredencial(sesion.organizacionId, sesion.miembroId, proveedor, { [campo]: valor });
  }
}

// Sesión de Make One para la petición actual. null = tiene cuenta de Clerk pero no es de ningún equipo
// (sin invitación, con varias invitaciones por elegir, sin permiso para fundar o con el correo sin verificar).
export const obtenerSesion = cache(async (): Promise<Sesion | null> => {
  const { userId } = await auth();
  if (!userId) redirect("/entrar");
  const miembro = await buscarMiembro(userId);
  if (miembro) return miembro;
  const u = await usuarioVerificado(userId);
  if (!u) return null;

  // 1) El primer ingreso de todos funda tu empresa.
  await fundarEmpresa(u);
  const fundador = await buscarMiembro(userId);
  if (fundador) {
    await sembrarLlavesIniciales(fundador);
    return fundador;
  }
  // 2) Invitación: si es una sola, entra; si son varias, elige en /sin-acceso.
  const invitaciones = await invitacionesPendientes(u.correo);
  if (invitaciones.length > 1) return null;
  if (invitaciones.length === 1) {
    await aceptarInvitacion(u, invitaciones[0].id);
    return buscarMiembro(userId);
  }
  // 3) Correos del dueño: al equipo de tu empresa.
  await entrarComoDueno(u);
  const dueno = await buscarMiembro(userId);
  if (dueno) return dueno;
  // 4) Cliente nuevo autorizado: su propia organización.
  await fundarPropia(u);
  return buscarMiembro(userId);
});

// /unirse/<organización>: entra como operador a ESA organización solo mientras su acceso esté abierto.
export async function unirseConAccesoAbierto(organizacionId: string): Promise<boolean> {
  const { userId } = await auth();
  if (!userId) redirect("/entrar");
  if (await buscarMiembro(userId)) return true;
  const u = await usuarioVerificado(userId);
  if (!u) return false;
  await sqlNeon`
    INSERT INTO make_one.memberships (organization_id, clerk_user_id, email, name, role, open_access)
    SELECT id, ${userId}, ${u.correo}, ${u.nombre}, 'operador', true FROM make_one.organizations
    WHERE id = ${organizacionId} AND (settings->>'accesoAbiertoHasta')::timestamptz > now()
    ON CONFLICT (clerk_user_id) DO NOTHING`;
  return Boolean(await buscarMiembro(userId));
}

// Para /sin-acceso: invitaciones entre las que puede elegir quien no es de ningún equipo.
export async function invitacionesDeLaSesion() {
  const { userId } = await auth();
  if (!userId) return [];
  const u = await usuarioVerificado(userId);
  return u ? invitacionesPendientes(u.correo) : [];
}

// Elegir una invitación (la persona la eligió en /sin-acceso). El correo se toma de la sesión, no del navegador.
export async function elegirInvitacion(invitacionId: string): Promise<boolean> {
  const { userId } = await auth();
  if (!userId) redirect("/entrar");
  if (await buscarMiembro(userId)) return true;
  const u = await usuarioVerificado(userId);
  if (!u) return false;
  await aceptarInvitacion(u, invitacionId);
  return Boolean(await buscarMiembro(userId));
}

// Para páginas y acciones que solo tienen sentido con un miembro.
export async function exigirSesion(): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/sin-acceso");
  return sesion;
}

export async function exigirDueno(): Promise<Sesion> {
  const sesion = await exigirSesion();
  if (sesion.rol !== "dueno") throw new Error("Solo el dueño puede cambiar esto.");
  return sesion;
}

// Las zonas y los datos abiertos los comparten todas las organizaciones: borrarlas solo lo hace el dueño de
// tu empresa (sus correos), no el dueño de cualquier organización.
export async function exigirDuenoDeLaPlataforma(): Promise<Sesion> {
  const sesion = await exigirDueno();
  if (!sesion.correo || !CORREOS_DUENO.includes(sesion.correo.toLowerCase())) {
    throw new Error(`Las zonas cargadas las comparten todos los equipos: solo ${MARCA.empresa} puede borrarlas.`);
  }
  return sesion;
}
