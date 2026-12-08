// Compilación de Next para Cloudflare Workers (la llama open-next.config.ts como buildCommand).
// Marca COMPILAR_PARA_CLOUDFLARE=1 para que next.config.ts cambie DuckDB (módulo nativo) por un sustituto,
// y usa webpack (con Turbopack, en Windows los enlaces simbólicos @duckdb/node-api-<hash> requieren permisos de
// administrador, y el sustituto se aplica con un plugin de webpack).
import { spawnSync } from "node:child_process";

const r = spawnSync("npx", ["next", "build", "--webpack"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, COMPILAR_PARA_CLOUDFLARE: "1" },
});
process.exit(r.status ?? 1);
