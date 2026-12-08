// Servidor del contenedor «make-one-zonas»: lee de Overture Maps (S3 público, sin cuenta) los negocios de una
// caja con DuckDB, lo mismo que src/features/zonas/cargar.ts hace en Vercel y en local. Un Worker no puede
// cargar DuckDB (módulo nativo): por eso vive en un contenedor de Cloudflare.
//
// POST /consulta {minLat, minLng, maxLat, maxLng, edicion} → NDJSON: 1.ª línea {"total": N}, luego un negocio
// por línea. GET /salud → ok. Solo lo llama el Worker make-one por su enlace de servicio (sin dirección pública).
//
// No lleva llaves ni toca la base: Make One guarda lo leído en Neon con su propio código (guardarOverture).
// El Worker lo copia al contenedor en la variable SERVIDOR (worker.js); se prueba en local con
// `node cloudflare/zonas/servidor.mjs` si @duckdb/node-api está instalado.
import http from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { rootCertificates } from "node:tls";
import { DuckDBInstance } from "@duckdb/node-api";

// La imagen slim de Node no trae los certificados del sistema (DuckDB lee S3 con libcurl): se escriben los
// mismos que trae Node donde libcurl los busca, y además se le pasan a DuckDB con ca_cert_file.
const CA = "/tmp/ca.pem";
const pem = rootCertificates.join("\n");
writeFileSync(CA, pem);
try {
  mkdirSync("/etc/ssl/certs", { recursive: true });
  writeFileSync("/etc/ssl/certs/ca-certificates.crt", pem);
} catch (e) {
  console.error("[zonas] no se pudieron escribir los certificados del sistema:", e?.message ?? e);
}

let instancia;
async function conexion() {
  if (!instancia) {
    instancia = await DuckDBInstance.create(":memory:");
    const c = await instancia.connect();
    await c.run("SET home_directory='/tmp'; SET extension_directory='/tmp/duckdb_ext'; INSTALL httpfs; LOAD httpfs;");
    c.closeSync();
  }
  const con = await instancia.connect();
  await con.run(`LOAD httpfs; SET s3_region='us-west-2'; SET ca_cert_file='${CA}';`);
  return con;
}

const n = (x) => Number(Number(x).toFixed(6));

async function consultar({ minLat, minLng, maxLat, maxLng, edicion }) {
  const caja = [minLat, minLng, maxLat, maxLng];
  if (!caja.every((v) => typeof v === "number" && Number.isFinite(v))) throw new Error("Caja inválida");
  if (maxLat - minLat <= 0 || maxLng - minLng <= 0 || maxLat - minLat > 0.6 || maxLng - minLng > 0.6) throw new Error("Caja fuera de tamaño");
  if (typeof edicion !== "string" || !/^\d{4}-\d{2}-\d{2}[0-9A-Za-z.-]*$/.test(edicion)) throw new Error("Edición inválida");
  const con = await conexion();
  try {
    const lector = await con.runAndReadAll(`
      SELECT id, names.primary AS name, basic_category, taxonomy.primary AS categoria, websites, socials,
        len(phones) > 0 AS tel, len(emails) > 0 AS correo,
        addresses[1].freeform AS direccion, addresses[1].locality AS localidad, addresses[1].region AS region, addresses[1].country AS pais,
        bbox.xmin AS lon, bbox.ymin AS lat
      FROM read_parquet('s3://overturemaps-us-west-2/release/${edicion}/theme=places/type=place/*', hive_partitioning=1)
      WHERE bbox.xmin BETWEEN ${n(minLng)} AND ${n(maxLng)} AND bbox.ymin BETWEEN ${n(minLat)} AND ${n(maxLat)}
        AND names.primary IS NOT NULL`);
    return lector.getRowObjectsJson();
  } finally {
    con.closeSync();
  }
}

http
  .createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/salud") return res.end(`ok ${process.env.VERSION_SERVIDOR ?? ""}`);
    if (req.method !== "POST" || req.url !== "/consulta") {
      res.statusCode = 404;
      return res.end();
    }
    let cuerpo = "";
    for await (const parte of req) cuerpo += parte;
    try {
      const filas = await consultar(JSON.parse(cuerpo));
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      res.write(JSON.stringify({ total: filas.length }) + "\n");
      for (const f of filas) {
        if (!res.write(JSON.stringify(f) + "\n")) await new Promise((r) => res.once("drain", r));
      }
      res.end();
    } catch (e) {
      console.error("[zonas]", e?.message ?? e);
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(e?.message ?? e) }));
    }
  })
  .listen(8080, () => console.log("[zonas] escuchando en 8080"));
