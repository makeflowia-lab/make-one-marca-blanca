import "./informe.css";
import "./base.css";

// El informe público usa solo los estilos del prototipo del informe (generados en informe.css).
export default function InformeLayout({ children }: { children: React.ReactNode }) {
  return <div className="informe">{children}</div>;
}
