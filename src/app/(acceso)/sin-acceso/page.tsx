import { redirect } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { invitacionesDeLaSesion, obtenerSesion } from "@/features/cuenta/sesion";
import { elegirEquipo } from "@/features/cuenta/elegir";
import { MARCA } from "@/config/marca";

export const metadata = { title: "Sin acceso" };

export default async function SinAcceso() {
  // Quien ya puede entrar (lo invitaron, o se abrió el acceso mientras veía esta página) pasa al panel.
  if (await obtenerSesion()) redirect("/tablero");
  // Con invitaciones de varias organizaciones, la persona elige (nunca se elige «la primera» por ella).
  const invitaciones = await invitacionesDeLaSesion();
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <div className="panel" style={{ maxWidth: 440 }}>
        <div className="panel__head">
          <span className="panel__title">Make One</span>
        </div>
        <div className="panel__body">
          {invitaciones.length > 1 ? (
            <>
              <h2>Te invitaron a varios equipos</h2>
              <p style={{ color: "var(--ink-2)" }}>Elige a cuál entras. Tu cuenta queda en ese equipo.</p>
              {invitaciones.map((i) => (
                <form key={i.id} action={elegirEquipo}>
                  <input type="hidden" name="invitacionId" value={i.id} />
                  <button type="submit" className="btn" style={{ justifySelf: "start" }}>
                    Entrar a {i.organizacion} ({i.rol === "dueno" ? "dueño" : "operador"})
                  </button>
                </form>
              ))}
            </>
          ) : (
            <>
              <h2>Tu cuenta todavía no tiene acceso</h2>
              <p style={{ color: "var(--ink-2)" }}>Make One es de uso interno de {MARCA.empresa}. Pide al dueño de tu equipo que te invite y vuelve a entrar.</p>
            </>
          )}
          <SignOutButton redirectUrl="/entrar">
            <button type="button" className="btn" style={{ justifySelf: "start" }}>
              Salir
            </button>
          </SignOutButton>
        </div>
      </div>
    </main>
  );
}
