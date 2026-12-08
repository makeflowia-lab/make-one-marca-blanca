"use client";

import { useActionState } from "react";
import { guardarConversacion, guardarDemo, type Resultado } from "@/features/diagnosticos/revision";

type Nota = { id: string; createdAt: Date; notes: string | null; ownerAnswers: Record<string, string>; nextStep: string | null };

const preguntas = (salud: boolean) => [
  ["pacientes", `¿Cuántos ${salud ? "pacientes" : "clientes"} nuevos llegan al mes, y cómo lo encontraron?`],
  ["whatsapp", "¿Quién contesta el WhatsApp, y en cuánto tiempo?"],
  ["acceso", "¿Tiene acceso a las estadísticas de su página y al panel de su perfil de negocio?"],
] as const;
type Pregunta = ReturnType<typeof preguntas>[number];

const fecha = (d: Date) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Mexico_City" }).format(new Date(d));

// Pestaña "Conversación": notas de la llamada, respuestas a SOLO LO SABE USTED y siguiente paso.
export function Conversacion({ diagnosticoId, notas, demoUrl, salud }: { diagnosticoId: string; notas: Nota[]; demoUrl: string | null; salud: boolean }) {
  const PREGUNTAS: readonly Pregunta[] = preguntas(salud);
  const [r, guardar, guardando] = useActionState<Resultado, FormData>(guardarConversacion, null);
  const [rd, guardarD, guardandoD] = useActionState<Resultado, FormData>(guardarDemo, null);
  return (
    <div className="grid2">
      <form action={guardar} className="panel">
        <div className="panel__head">
          <span className="panel__title">Nueva nota</span>
          <span className="muted">Datos personales: con aviso de privacidad</span>
        </div>
        <div className="panel__body">
          <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
          <div className="field">
            <label htmlFor="notas">Qué reconoció el dueño</label>
            <textarea id="notas" name="notas" className="input" rows={4} style={{ padding: 10 }} maxLength={4000} />
          </div>
          {PREGUNTAS.map(([k, p]) => (
            <div className="field" key={k}>
              <label htmlFor={k}>Solo lo sabe usted · {p}</label>
              <input id={k} name={k} className="input" maxLength={500} />
            </div>
          ))}
          <div className="field">
            <label htmlFor="siguientePaso">Siguiente paso</label>
            <input id="siguientePaso" name="siguientePaso" className="input" placeholder="Llamar el jueves" maxLength={200} />
          </div>
          <div className="row">
            <button className="btn btn--primary" disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar nota"}
            </button>
            {r ? <span className={r.ok ? "aviso-ok" : "aviso-error"}>{r.mensaje}</span> : null}
          </div>
        </div>
      </form>
      <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
        <form action={guardarD} className="panel">
          <div className="panel__head">
            <span className="panel__title">Demo para la propuesta</span>
          </div>
          <div className="panel__body">
            <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
            <div className="field">
              <label htmlFor="demo">Enlace a la demo de su página</label>
              <input id="demo" name="demo" className="input input--mono" defaultValue={demoUrl ?? ""} placeholder="https://…" />
            </div>
            <div className="row">
              <button className="btn" disabled={guardandoD}>
                Guardar
              </button>
              {rd ? <span className={rd.ok ? "aviso-ok" : "aviso-error"}>{rd.mensaje}</span> : null}
            </div>
          </div>
        </form>
        <div className="panel">
          <div className="panel__head">
            <span className="panel__title">Historial</span>
          </div>
          <div className="panel__body">
            {notas.length ? (
              <ol className="ops" style={{ borderTop: 0 }}>
                {notas.map((n) => (
                  <li key={n.id} style={{ gridTemplateColumns: "1fr" }}>
                    <div className="body">
                      <span className="mono muted">{fecha(n.createdAt)}</span>
                      {n.notes ? <p>{n.notes}</p> : null}
                      {Object.entries(n.ownerAnswers).map(([k, v]) => (
                        <p key={k} className="muted">
                          {PREGUNTAS.find(([c]) => c === k)?.[1]} <b style={{ color: "var(--ink)" }}>{v}</b>
                        </p>
                      ))}
                      {n.nextStep ? <p>Siguiente paso: {n.nextStep}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">Sin notas todavía.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
