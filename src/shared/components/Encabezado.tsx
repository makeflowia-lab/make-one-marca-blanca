// Encabezado de cada vista, igual al prototipo: antetítulo numerado ("01 · Tablero"), título y acciones.
export function Encabezado({
  kicker,
  titulo,
  bajada,
  children,
}: {
  kicker: React.ReactNode;
  titulo: string;
  bajada?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="head">
      <div className="kicker">{kicker}</div>
      <div className="spread">
        {bajada ? (
          <div style={{ display: "grid", gap: 4 }}>
            <h1>{titulo}</h1>
            {bajada}
          </div>
        ) : (
          <h1>{titulo}</h1>
        )}
        {children ? <div className="row">{children}</div> : null}
      </div>
    </div>
  );
}
