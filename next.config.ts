import path from "node:path";
import type { NextConfig } from "next";

// Compilación para Cloudflare Workers (la marca open-next.config.ts). DuckDB es un módulo nativo que un Worker
// no puede cargar: ahí se cambia por un sustituto que responde «no disponible». En Vercel y en local todo queda
// exactamente como antes.
const paraCloudflare = process.env.COMPILAR_PARA_CLOUDFLARE === "1";
const sinDuckdb = path.join(process.cwd(), "src/shared/lib/sin-duckdb.ts");

const nextConfig: NextConfig = {
  // En Cloudflare no hay optimizador de imágenes de Next (la app no usa next/image; queda por seguridad).
  images: { unoptimized: true },
  // DuckDB es un módulo nativo: no se empaqueta y su binario viaja con la función que carga zonas.
  serverExternalPackages: paraCloudflare ? [] : ["@duckdb/node-api", "@duckdb/node-bindings"],
  outputFileTracingIncludes: paraCloudflare ? {} : { "/api/zonas": ["./node_modules/@duckdb/**/*"] },
  ...(paraCloudflare
    ? {
        webpack: (
          config: { plugins: unknown[] },
          { webpack }: { webpack: { NormalModuleReplacementPlugin: new (re: RegExp, to: string) => unknown } },
        ) => {
          config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^@duckdb\/node-api$/, sinDuckdb));
          return config;
        },
      }
    : {}),
  // Herramienta interna: nada se indexa.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default nextConfig;
