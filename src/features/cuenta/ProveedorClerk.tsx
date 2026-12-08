import { ClerkProvider } from "@clerk/nextjs";
import { esMX } from "@clerk/localizations";

// Apariencia de Clerk alineada a la identidad: acento verde petróleo, radio 0, Plex, bordes en vez de sombras.
const apariencia = {
  variables: {
    colorPrimary: "#1f6f6a",
    colorForeground: "#16191a",
    colorBackground: "#ffffff",
    borderRadius: "0px",
    fontFamily: "var(--font-plex-sans), Helvetica Neue, Arial, sans-serif",
  },
  elements: {
    cardBox: { boxShadow: "none", border: "1px solid #d0d2d1" },
  },
};

// Solo el panel y la entrada usan Clerk; el informe público no lo carga.
export function ProveedorClerk({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider localization={esMX} appearance={apariencia}>
      {children}
    </ClerkProvider>
  );
}
