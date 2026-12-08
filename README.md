# Make One · marca blanca

Diagnóstico de captación digital de un negocio local: informe web con evidencia, competencia cercana,
oportunidades y plan de acción, con tu marca.

**Pila:** Next.js 16 · Clerk (inicio de sesión) · Neon (Postgres) · Drizzle · Cloudflare Workers (OpenNext) · MapLibre.

👉 **Empieza aquí: [GUIA-INSTALACION.md](GUIA-INSTALACION.md)**

En resumen:
1. Pon tu marca en `src/config/marca.ts` y tus datos legales en `src/shared/lib/prestador.ts`.
2. Copia `.env.example` a `.env.local` y pon tus llaves (Neon, Clerk…).
3. `npm ci` → `npm run db:migrate` → `npm run dev`.
4. Dentro de la app, en **Configuración**, activa tu modelo de IA y los demás servicios.
