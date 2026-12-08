// Worker «make-one-zonas»: carga zonas nuevas de Overture Maps para Make One en Cloudflare (1-nov-2026).
// DuckDB es un módulo nativo que el Worker make-one no puede cargar; aquí corre en un contenedor de Cloudflare.
// Sin dirección pública (sin workers.dev, vistas previas, rutas ni dominio): solo lo llama make-one por su
// enlace de servicio ZONAS. No lleva llaves.
//
// El contenedor usa la imagen pública oficial de Node (Docker Hub), así no hace falta compilar una imagen con
// Docker: al encender instala @duckdb/node-api y arranca servidor.mjs (que viaja en la variable SERVIDOR).
// Se apaga solo tras 3 minutos sin uso (solo se cobra mientras está encendido).
import { Container, getContainer } from "@cloudflare/containers";
import SERVIDOR from "./servidor.mjs";

const DUCKDB = "@duckdb/node-api@1.5.6-r.1";

// Huella del programa del contenedor: si después de publicar sigue encendido uno con el programa anterior,
// se reinicia (el contenedor solo lee SERVIDOR al encender).
let h = 5381;
for (let i = 0; i < SERVIDOR.length; i++) h = ((h << 5) + h + SERVIDOR.charCodeAt(i)) >>> 0;
const VERSION_SERVIDOR = h.toString(16);
const ESPERA = { ports: 8080, cancellationOptions: { portReadyTimeoutMS: 240_000, instanceGetTimeoutMS: 60_000 } };

export class CargadorZonas extends Container {
  defaultPort = 8080;
  sleepAfter = "3m";
  enableInternet = true; // S3 de Overture, registro de npm y extensiones de DuckDB
  envVars = { SERVIDOR, VERSION_SERVIDOR, HOME: "/tmp", NODE_ENV: "production" };
  entrypoint = [
    "sh",
    "-c",
    `set -e; mkdir -p /app && cd /app; [ -d node_modules/@duckdb/node-api ] || npm i --no-audit --no-fund --loglevel=error ${DUCKDB}; printf '%s' "$SERVIDOR" > servidor.mjs; exec node servidor.mjs`,
  ];

  async fetch(request) {
    // La primera vez instala DuckDB (alrededor de un minuto): se espera más que los 20 s de fábrica.
    await this.startAndWaitForPorts(ESPERA);
    const salud = await this.containerFetch(new Request("http://contenedor/salud"), 8080)
      .then((r) => r.text())
      .catch(() => "");
    if (salud !== `ok ${VERSION_SERVIDOR}`) {
      console.log("[zonas] el contenedor corre otro programa; se reinicia", JSON.stringify(salud), VERSION_SERVIDOR);
      await this.destroy();
      for (let i = 0; i < 40 && this.ctx.container.running; i++) await new Promise((r) => setTimeout(r, 500));
      await this.startAndWaitForPorts(ESPERA);
    }
    const res = await this.containerFetch(request, 8080);
    const salida = new Response(res.body, res);
    salida.headers.set("x-cargador", VERSION_SERVIDOR);
    return salida;
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const valida = (request.method === "POST" && pathname === "/consulta") || (request.method === "GET" && pathname === "/salud");
    if (!valida) return new Response("No encontrado", { status: 404 });
    return getContainer(env.CARGADOR, "cargador-1").fetch(request);
  },
};
