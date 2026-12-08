"use client";

import { eliminarExpediente } from "@/features/diagnosticos/revision";

// Borra el expediente tras confirmar; después se puede buscar y diagnosticar de nuevo el mismo negocio.
export function EliminarExpediente({ diagnosticoId, publicado }: { diagnosticoId: string; publicado: boolean }) {
  return (
    <form
      action={eliminarExpediente}
      onSubmit={(e) => {
        const aviso = publicado
          ? "Este informe está publicado: su enlace dejará de abrir. ¿Eliminar el expediente y todo su análisis?"
          : "¿Eliminar el expediente y todo su análisis? No se puede deshacer.";
        if (!window.confirm(aviso)) e.preventDefault();
      }}
    >
      <input type="hidden" name="diagnosticoId" value={diagnosticoId} />
      <button className="muted" style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer", color: "#9d4a3f" }}>
        Eliminar expediente
      </button>
    </form>
  );
}
