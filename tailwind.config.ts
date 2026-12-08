import type { Config } from "tailwindcss";

// Identidad "Editorial" (tokens de la marca, los mismos que usa el
// panel de la máquina de contacto en frío): papel claro, tinta casi negra, un solo acento
// verde petróleo, radio 0 y bordes de 1 px en vez de sombras. Aire de laboratorio, sin neón.
// "room" es la sala oscura donde vive la vista de mapa ("ojo de dios"), como en el prototipo.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f4f5f4",
        surface: "#eaecea",
        card: "#ffffff",
        line: "#d0d2d1",
        "line-soft": "#e2e3e3",
        ink: "#16191a",
        "ink-2": "#47494a",
        "ink-3": "#595b5b",
        accent: {
          100: "#e8f3f1",
          400: "#7db4ad",
          DEFAULT: "#1f6f6a",
          text: "#185852",
          800: "#12423e",
          900: "#0d2f2c",
        },
        warn: { DEFAULT: "#9a7a2a", text: "#6b541c" },
        bad: "#9d4a3f",
        room: { DEFAULT: "#121716", 2: "#1b2120", line: "#2d3533", text: "#eef1f0", "text-2": "#a9b3b0" },
      },
      borderRadius: { none: "0px" },
      fontFamily: {
        sans: ["var(--font-plex-sans)", "Helvetica Neue", "Arial", "system-ui", "sans-serif"],
        heading: ["var(--font-plex-sans-condensed)", "Arial Narrow", "Helvetica Neue", "Arial", "sans-serif"],
        mono: ["var(--font-plex-mono)", "ui-monospace", "Cascadia Mono", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
