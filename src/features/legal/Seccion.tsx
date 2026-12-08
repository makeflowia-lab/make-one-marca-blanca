// Sección de una página legal con las piezas del informe público (antetítulo numerado, título y
// cuerpo), para que el aviso y los términos se lean como el resto de lo público de Make One.
export function Seccion({ id, n, etiqueta, titulo, children }: { id: string; n?: string; etiqueta: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="sec" aria-labelledby={`t-${id}`}>
      <div className="sec__head">
        <div className="kicker">
          {n ? <span className="n">{n}</span> : null}
          {n ? `· ${etiqueta}` : etiqueta}
        </div>
        <h2 id={`t-${id}`}>{titulo}</h2>
      </div>
      <div style={{ display: "grid", gap: 14, maxWidth: "var(--measure)" }}>{children}</div>
    </section>
  );
}
