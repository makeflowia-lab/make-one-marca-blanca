import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { Encabezado } from "@/shared/components/Encabezado";
import { exigirSesion } from "@/features/cuenta/sesion";
import { GRUPOS, PROVEEDORES, type GrupoProveedor } from "@/features/proveedores/catalogo";
import { estadoProveedores } from "@/features/proveedores/servicio";
import { resumenDatosAbiertos } from "@/features/datos-abiertos/servicio";
import { FormularioProveedor } from "@/features/proveedores/components/FormularioProveedor";
import { fecha } from "@/features/diagnosticos/formato";
import { estadoPresupuestoMapa } from "@/features/mapa/presupuesto";
import { BarraPresupuesto } from "@/features/mapa/components/BarraPresupuesto";
import { FormularioPresupuesto } from "@/features/mapa/components/FormularioPresupuesto";
import { CARTO_TOPE_CUENTA } from "@/features/mapa/limites";
import { FormularioAjustes } from "@/features/proveedores/components/FormularioAjustes";
import { espacioBaseMb, LIMITE_BASE_MB } from "@/features/zonas/cargar";
import { borrarZona } from "@/features/zonas/acciones";
import { cancelarInvitacion, quitarMiembro } from "@/features/cuenta/equipo";
import { FormularioInvitar } from "@/features/cuenta/components/FormularioInvitar";
import { EliminarMiCuenta } from "@/features/cuenta/components/EliminarMiCuenta";
import { esTitular } from "@/features/cuenta/borrado";

export const metadata = { title: "Configuración" };

export default async function Configuracion() {
  const sesion = await exigirSesion();
  const esDueno = sesion.rol === "dueno";
  const [estados, datos, miembros, mapa, [org], zonas, espacio, invitaciones, titular] = await Promise.all([
    estadoProveedores(sesion.organizacionId),
    resumenDatosAbiertos(),
    db
      .select()
      .from(schema.memberships)
      .where(eq(schema.memberships.organizationId, sesion.organizacionId))
      .orderBy(asc(schema.memberships.createdAt)),
    estadoPresupuestoMapa(sesion.organizacionId),
    db
      .select({ name: schema.organizations.name, settings: schema.organizations.settings })
      .from(schema.organizations)
      .where(eq(schema.organizations.id, sesion.organizacionId)),
    db.select().from(schema.zones).orderBy(asc(schema.zones.loadedAt)),
    espacioBaseMb(),
    db
      .select()
      .from(schema.invitations)
      .where(and(eq(schema.invitations.organizationId, sesion.organizacionId), isNull(schema.invitations.acceptedAt)))
      .orderBy(asc(schema.invitations.createdAt)),
    esTitular(sesion),
  ]);
  const estadoDe = new Map(estados.map((e) => [e.id, e]));
  const abiertoHasta = org?.settings.accesoAbiertoHasta
    ? new Date(org.settings.accesoAbiertoHasta).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })
    : null;

  return (
    <section className="view" aria-labelledby="h-config">
      <Encabezado kicker="Configuración" titulo="Proveedores, datos y equipo" />

      {(Object.keys(GRUPOS) as GrupoProveedor[]).map((grupo) => (
        <section key={grupo} aria-labelledby={`h-${grupo}`} style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gap: 4 }}>
            <h2 id={`h-${grupo}`}>{GRUPOS[grupo].titulo}</h2>
            <p className="muted">{GRUPOS[grupo].nota}</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {PROVEEDORES.filter((p) => p.grupo === grupo).map((p) => {
              const e = estadoDe.get(p.id);
              const chip = e?.ultimaPrueba
                ? e.ultimaPrueba.ok
                  ? ["chip chip--acc", "Probada"]
                  : ["chip chip--warn", "Prueba falló"]
                : e?.configurado
                  ? ["chip chip--acc", "Guardada"]
                  : ["chip", "Sin llave"];
              return (
                <article key={p.id} className="panel">
                  <div className="panel__head">
                    <span className="panel__title">{p.nombre}</span>
                    <span className={chip[0]}>{chip[1]}</span>
                  </div>
                  <div className="panel__body">
                    <p>{p.para}</p>
                    <p className="muted">{p.costo}</p>
                    <p className="muted">
                      {p.exposicion === "publica"
                        ? "Esta llave viaja al navegador: va restringida al dominio de Make One en el panel del proveedor."
                        : "Solo se usa en el servidor; nunca llega al navegador."}{" "}
                      <a href={p.dondeSacarla.url} target="_blank" rel="noreferrer noopener" className="link">
                        Dónde se saca
                      </a>
                    </p>
                    {e?.ultimaPrueba?.mensaje ? (
                      <p className="muted">
                        {fecha(e.ultimaPrueba.fecha)} · {e.ultimaPrueba.mensaje}
                      </p>
                    ) : null}
                    {esDueno ? <FormularioProveedor proveedor={p} configurado={Boolean(e?.configurado)} pistas={e?.pistas ?? {}} /> : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}

      <section aria-labelledby="h-propuesta" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <h2 id="h-propuesta">Datos para la propuesta</h2>
          <p className="muted">El botón «Escribir por WhatsApp» de la sección 09 de cada informe abre este número con el folio del diagnóstico.</p>
        </div>
        <div className="panel">
          <div className="panel__body">{esDueno ? <FormularioAjustes whatsapp={org?.settings.whatsappContacto} /> : <p className="muted">{org?.settings.whatsappContacto ? `+${org.settings.whatsappContacto}` : "Sin WhatsApp configurado."}</p>}</div>
        </div>
      </section>

      <section aria-labelledby="h-freno" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <h2 id="h-freno">Freno del mapa</h2>
          <p className="muted">
            CARTO no tiene tope automático: arriba de {CARTO_TOPE_CUENTA.toLocaleString("en-US")} tiles al mes, sumando todas las llaves de la
            cuenta (también la de onemillion), puede frenar o bloquear sin aviso. Make One cuenta sus propios tiles, avisa al 70 % de este
            presupuesto y pausa el mapa al llegar al 100 %. El contador se reinicia el día 1 (UTC), igual que el de CARTO.
          </p>
        </div>
        <div className="panel">
          <div className="panel__body">
            <BarraPresupuesto p={mapa} />
            {esDueno ? <FormularioPresupuesto actual={mapa.presupuesto} /> : null}
          </div>
        </div>
      </section>

      <section aria-labelledby="h-datos" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <h2 id="h-datos">Zonas con datos</h2>
          <p className="muted">
            Negocios de cualquier giro para buscar y comparar. El DENUE (INEGI) cubre México por estado; Overture Maps cubre el mundo y se carga solo
            cuando buscas en una zona nueva. Cada ciudad grande ocupa unos 70 MB de la base.
          </p>
        </div>
        <div className="panel">
          <div className="panel__body usage">
            <div className="usage__row">
              <div className="usage__top">
                <span>Espacio de la base</span>
                <span>
                  {espacio} / 500 MB
                </span>
              </div>
              <div className="track">
                <div className={`fill ${espacio > LIMITE_BASE_MB ? "fill--bad" : espacio > 300 ? "fill--warn" : ""}`} style={{ width: `${Math.min(100, (espacio / 500) * 100)}%` }} />
              </div>
            </div>
            <p className="muted">Arriba de {LIMITE_BASE_MB} MB ya no se cargan zonas nuevas; borra las que no uses (los expedientes creados no se pierden).</p>
          </div>
          <div className="table-wrap">
            <table className="t" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th>Zona</th>
                  <th>Fuente</th>
                  <th className="num">Negocios</th>
                  <th>Cargada</th>
                  {esDueno ? <th></th> : null}
                </tr>
              </thead>
              <tbody>
                {zonas.length === 0 ? (
                  <tr className="vacia">
                    <td colSpan={5} className="muted">
                      Todavía no hay zonas.
                    </td>
                  </tr>
                ) : (
                  zonas.map((z) => (
                    <tr key={z.id} className="vacia">
                      <td>{z.name}</td>
                      <td className="mono">{z.release}</td>
                      <td className="num">{z.places.toLocaleString("en-US")}</td>
                      <td>{fecha(z.loadedAt)}</td>
                      {esDueno ? (
                        <td>
                          <form action={borrarZona}>
                            <input type="hidden" name="zonaId" value={z.id} />
                            <button className="btn" style={{ minHeight: 30, fontSize: 13.5 }}>
                              Borrar
                            </button>
                          </form>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        {datos.length ? (
          <p className="muted">
            Total cargado: {datos.map((d) => `${d.fuente === "denue" ? "INEGI · DENUE" : "Overture"} ${d.edicion.replace(/^(DENUE|Overture) /, "")}: ${d.total.toLocaleString("en-US")}`).join(" · ")}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="h-equipo" style={{ display: "grid", gap: 12 }}>
        <h2 id="h-equipo">Equipo</h2>
        <div className="panel">
          <div className="table-wrap">
            <table className="t" style={{ minWidth: 420 }}>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  {esDueno ? <th></th> : null}
                </tr>
              </thead>
              <tbody>
                {miembros.map((m) => (
                  <tr key={m.id} className="vacia">
                    <td>{m.name ?? "Sin nombre"}</td>
                    <td className="mono">{m.email}</td>
                    <td>
                      <span className={m.role === "dueno" ? "chip chip--acc" : "chip"}>{m.role === "dueno" ? "Dueño" : "Operador"}</span>
                    </td>
                    {esDueno ? (
                      <td>
                        {m.id !== sesion.miembroId ? (
                          <form action={quitarMiembro}>
                            <input type="hidden" name="miembroId" value={m.id} />
                            <button className="btn" style={{ minHeight: 30, fontSize: 13.5 }}>
                              Quitar
                            </button>
                          </form>
                        ) : (
                          <span className="muted">usted</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
                {invitaciones.map((i) => (
                  <tr key={i.id} className="vacia">
                    <td className="muted">Invitación pendiente</td>
                    <td className="mono">{i.email}</td>
                    <td>
                      <span className="chip chip--warn">{i.role === "dueno" ? "Dueño" : "Operador"}</span>
                    </td>
                    {esDueno ? (
                      <td>
                        <form action={cancelarInvitacion}>
                          <input type="hidden" name="invitacionId" value={i.id} />
                          <button className="btn" style={{ minHeight: 30, fontSize: 13.5 }}>
                            Cancelar
                          </button>
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {esDueno ? (
          <div className="panel">
            <div className="panel__head">
              <span className="panel__title">Invitar al equipo</span>
            </div>
            <div className="panel__body">
              <FormularioInvitar />
            </div>
          </div>
        ) : null}
        <p className="muted">
          {abiertoHasta
            ? `Acceso abierto hasta el ${abiertoHasta} (hora del centro de México): quien entre con su cuenta de Google por el enlace /unirse/${sesion.organizacionId} queda en esta lista como operador. A esa hora se cierra solo y salen del equipo quienes entraron sin invitación.`
            : "Quien no esté en esta lista ni tenga invitación ve \"sin acceso\" aunque tenga cuenta."}
        </p>
      </section>

      <section aria-labelledby="h-mi-cuenta" style={{ display: "grid", gap: 12 }}>
        <h2 id="h-mi-cuenta">Mi cuenta</h2>
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Tus datos en Excel</span>
          </div>
          <div className="panel__body" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {[
              ["todo", "Todo en un archivo"],
              ["expedientes", "Expedientes"],
              ["hallazgos", "Hallazgos"],
              ["competencia", "Competencia"],
              ["notas", "Conversaciones"],
              ["seo", "Análisis SEO"],
              ["costos", "Costos"],
              ["equipo", "Equipo e invitaciones"],
            ].map(([seccion, texto]) => (
              <a key={seccion} href={`/api/descargas?seccion=${seccion}`} className={seccion === "todo" ? "btn btn--primary" : "btn"} download>
                {texto}
              </a>
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Eliminar mi cuenta</span>
          </div>
          <div className="panel__body">
            <EliminarMiCuenta titular={titular} equipo={org?.name ?? "Make One"} personas={miembros.length} />
          </div>
        </div>
      </section>

      <p className="muted">
        <Link href="/aviso-de-privacidad" className="link">
          Aviso de privacidad
        </Link>{" "}
        ·{" "}
        <Link href="/terminos-y-condiciones" className="link">
          Términos y condiciones
        </Link>
      </p>
    </section>
  );
}
