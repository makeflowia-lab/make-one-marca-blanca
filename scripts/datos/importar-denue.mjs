// Carga una edición del DENUE (INEGI) a make_one.open_places. Se repite en cada edición semestral.
//
//   node --env-file=.env.local scripts/datos/importar-denue.mjs <denue_inegi_XX_.csv> "DENUE 05/2026" [clases]
//
// - El CSV por estado se descarga de https://www.inegi.org.mx/app/descarga/ (viene en Latin-1).
// - clases: códigos SCIAN separados por coma. Por defecto todas: cualquier giro se puede diagnosticar.
// - Se guarda si tiene teléfono y correo, nunca el dato: muchos son de personas.
// - Cita obligatoria en el informe: "Fuente: INEGI, Directorio Estadístico Nacional de Unidades
//   Económicas (DENUE) <edición>", indicando que los datos se transformaron.
import { createReadStream } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { familiaDe } from "../../src/features/giros/familias.ts";
import { normalizar } from "../../src/shared/lib/texto.ts";

const [ruta, edicion, clasesArg] = process.argv.slice(2);
if (!ruta || !edicion) {
  console.error('Uso: importar-denue.mjs <archivo.csv> "DENUE 05/2026" [621211,621212]');
  process.exit(1);
}
const CLASES = clasesArg ? new Set(clasesArg.split(",").map((c) => c.trim())) : null;
const sql = neon(process.env.DATABASE_URL);

// Lector CSV (RFC 4180) por flujo: comillas dobles, comas y saltos de línea dentro de comillas.
async function* filasCsv(archivo) {
  let campo = "";
  let fila = [];
  let enComillas = false;
  for await (const trozo of createReadStream(archivo, { encoding: "latin1", highWaterMark: 1 << 20 })) {
    for (let i = 0; i < trozo.length; i++) {
      const c = trozo[i];
      if (enComillas) {
        if (c === '"') {
          if (trozo[i + 1] === '"') {
            campo += '"';
            i++;
          } else enComillas = false;
        } else campo += c;
        continue;
      }
      if (c === '"') enComillas = true;
      else if (c === ",") {
        fila.push(campo);
        campo = "";
      } else if (c === "\n") {
        fila.push(campo.replace(/\r$/, ""));
        yield fila;
        fila = [];
        campo = "";
      } else campo += c;
    }
  }
  if (campo || fila.length) {
    fila.push(campo);
    yield fila;
  }
}

const limpio = (v) => (v ?? "").replace(/\s+/g, " ").trim();
const MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "en"]);
// "SAN CRISTÓBAL DE LAS CASAS" → "San Cristóbal de las Casas" (artículos en minúscula salvo al inicio).
const titulo = (v) =>
  limpio(v)
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && MENORES.has(p) ? p : p.replace(/(^|[.(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())))
    .join(" ");

function direccion(r) {
  // Sin repetir el tipo cuando ya viene en el nombre ("CARRETERA" + "CARRETERA PANAMERICANA").
  const tipo = limpio(r.tipo_vial);
  const via = limpio(r.nom_vial);
  const conTipo = tipo && tipo !== "NINGUNO" && !via.toUpperCase().startsWith(tipo.toUpperCase());
  const calle = [conTipo ? titulo(tipo) : "", titulo(via)].filter(Boolean).join(" ");
  const numero = limpio(r.numero_ext) || (limpio(r.letra_ext) === "SN" ? "s/n" : limpio(r.letra_ext));
  const colonia = r.nomb_asent ? `${titulo(r.tipo_asent)} ${titulo(r.nomb_asent)}`.trim() : "";
  return [[calle, numero].filter(Boolean).join(" "), colonia, limpio(r.cod_postal) ? `C.P. ${limpio(r.cod_postal)}` : ""]
    .filter(Boolean)
    .join(", ");
}

let encabezado = null;
let lote = [];
let leidas = 0;
let cargadas = 0;

async function guardar() {
  if (!lote.length) return;
  const filas = lote;
  lote = [];
  const columnas = ["source", "source_id", "release", "name", "name_norm", "category", "activity", "familia", "country", "address", "municipality", "state", "lat", "lng", "website", "has_phone", "has_email", "employees_band", "registered_at"];
  const valores = [];
  const marcas = filas.map((f, i) => `(${columnas.map((_, j) => `$${i * columnas.length + j + 1}`).join(",")})`);
  for (const f of filas) valores.push(...columnas.map((c) => f[c]));
  await sql.query(
    `insert into make_one.open_places (${columnas.join(",")}) values ${marcas.join(",")}
     on conflict (source, source_id) do update set
       release = excluded.release, name = excluded.name, name_norm = excluded.name_norm, category = excluded.category,
       activity = excluded.activity, familia = excluded.familia, country = excluded.country, address = excluded.address,
       municipality = excluded.municipality, state = excluded.state, lat = excluded.lat, lng = excluded.lng,
       website = excluded.website, has_phone = excluded.has_phone, has_email = excluded.has_email,
       employees_band = excluded.employees_band, registered_at = excluded.registered_at, imported_at = now()`,
    valores,
  );
  cargadas += filas.length;
}

for await (const fila of filasCsv(ruta)) {
  if (!encabezado) {
    encabezado = fila.map((h) => h.replace(/^﻿/, "").trim());
    continue;
  }
  leidas++;
  const r = Object.fromEntries(encabezado.map((h, i) => [h, fila[i]]));
  if (CLASES && !CLASES.has(limpio(r.codigo_act))) continue;
  const lat = Number(r.latitud);
  const lng = Number(r.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  const nombre = limpio(r.nom_estab) || limpio(r.raz_social) || "Negocio sin nombre registrado";
  const www = limpio(r.www).toLowerCase();
  lote.push({
    source: "denue",
    source_id: limpio(r.id),
    release: edicion,
    name: titulo(nombre),
    name_norm: normalizar(`${nombre} ${limpio(r.raz_social)}`),
    category: `scian:${limpio(r.codigo_act)}`,
    activity: limpio(r.nombre_act) || null,
    familia: familiaDe("denue", limpio(r.codigo_act)),
    country: "MX",
    address: direccion(r) || null,
    municipality: titulo(r.municipio) || null,
    state: titulo(r.entidad) || null,
    lat,
    lng,
    website: www ? (/^https?:\/\//.test(www) ? www : `https://${www}`) : null,
    has_phone: Boolean(limpio(r.telefono)),
    has_email: Boolean(limpio(r.correoelec)),
    employees_band: limpio(r.per_ocu) || null,
    registered_at: /^\d{4}-\d{2}$/.test(limpio(r.fecha_alta)) ? `${limpio(r.fecha_alta)}-01` : null,
  });
  if (lote.length >= 400) await guardar();
}
await guardar();
console.log(`${edicion}: ${leidas.toLocaleString("es-MX")} filas leídas, ${cargadas.toLocaleString("es-MX")} negocios cargados (${CLASES ? `clases ${[...CLASES].join(", ")}` : "todos los giros"}).`);
