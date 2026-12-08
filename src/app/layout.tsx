import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import { MARCA } from "@/config/marca";

// Tipografía de la marca, servida desde el propio dominio por next/font. Los estilos van en
// cada grupo: el panel usa los del prototipo del SaaS y el informe público los del prototipo del
// informe, para que no se mezclen.
const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans" });
const plexSansCondensed = IBM_Plex_Sans_Condensed({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-plex-sans-condensed" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono" });

export const metadata: Metadata = {
  title: { default: "Make One", template: "%s · Make One" },
  description: `Diagnóstico de captación digital de un negocio local. ${MARCA.empresa}.`,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={`${plexSans.variable} ${plexSansCondensed.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
