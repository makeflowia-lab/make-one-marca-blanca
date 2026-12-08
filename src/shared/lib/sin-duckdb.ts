// Sustituto de @duckdb/node-api solo para la compilación de Cloudflare Workers (lo pone next.config.ts).
// DuckDB es un módulo nativo y un Worker no puede cargarlo: cargar una zona nueva desde Overture no está
// disponible ahí. En Vercel y en local se usa el DuckDB real; nada más cambia.
export const DuckDBInstance = {
  async create(): Promise<never> {
    throw new Error("Cargar zonas nuevas desde Overture no está disponible en este servidor. Las zonas ya cargadas funcionan igual.");
  },
};
