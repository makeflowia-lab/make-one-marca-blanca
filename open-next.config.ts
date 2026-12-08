// Configuración de OpenNext para Cloudflare. La app no usa ISR ni revalidate, así que no lleva caché incremental.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig({});

// La compilación para Cloudflare la hace scripts/compilar-cloudflare.mjs: webpack y DuckDB cambiado por un
// sustituto (un Worker no carga módulos nativos). El «build» normal (el de Vercel) no cambia.
export default { ...config, buildCommand: "node scripts/compilar-cloudflare.mjs" };
