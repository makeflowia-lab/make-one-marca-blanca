// Loader de Node para probar el código real de Make One contra PGlite (sin Docker, sin Neon, sin Clerk).
// Uso: APP_RAIZ=<clon de make-one> node --experimental-loader ./simular-one.mjs prueba-one.mjs
// La base PGlite la crea la prueba en globalThis.__pglite (hilo principal) antes de importar la app.
import { statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const RAIZ = process.env.APP_RAIZ;
const NM = pathToFileURL(path.join(RAIZ, "node_modules")).href;

const VIRTUALES = {
  // Cloudflare simulado: el enlace ZONAS y la cola COLA_TRABAJOS los pone la prueba en globalThis.__zonas y __cola.
  "@opennextjs/cloudflare": "export function getCloudflareContext() { if (!globalThis.__zonas && !globalThis.__cola) throw new Error(\"sin contexto\"); return { env: { ZONAS: globalThis.__zonas, COLA_TRABAJOS: globalThis.__cola } }; }",
  "server-only": "export {};",
  react: "export const cache = (f) => f; export default { cache: (f) => f };",
  "next/cache": "export function revalidatePath() {} export function revalidateTag() {}",
  "next/navigation": `
    export function redirect(url) { const e = new Error("NEXT_REDIRECT " + url); e.redirigeA = url; throw e; }
    export function notFound() { const e = new Error("NEXT_NOT_FOUND"); throw e; }`,
  "next/server": "export function after(f) { (globalThis.__despues ??= []).push(f); }",
  nodemailer: "export default { createTransport() { return { async sendMail() { return {}; } }; } };",
  "@clerk/nextjs/server": `
    export async function auth() { return { userId: globalThis.__clerkPrueba?.id ?? null }; }
    export async function currentUser() { return globalThis.__clerkPrueba ?? null; }
    export async function clerkClient() { return { users: { async deleteUser(id) { (globalThis.__borradosClerk ??= []).push(id); } } }; }`,
  // neon(): mismo trato que el cliente HTTP de Neon (sql\`...\` perezoso, .query y .transaction), sobre PGlite.
  "@neondatabase/serverless": `
    function consulta(text, params) {
      const q = { text, params, then(ok, mal) { return globalThis.__pglite.query(text, params).then((r) => r.rows).then(ok, mal); } };
      return q;
    }
    export function neon() {
      const sql = (partes, ...valores) => {
        let text = partes[0];
        valores.forEach((v, i) => { text += "$" + (i + 1) + partes[i + 1]; });
        return consulta(text, valores);
      };
      sql.query = (text, params = []) => consulta(text, params);
      sql.transaction = async (lista) => {
        const qs = typeof lista === "function" ? lista(sql) : lista;
        return globalThis.__pglite.transaction(async (tx) => {
          const salida = [];
          for (const q of qs) salida.push((await tx.query(q.text, q.params)).rows);
          return salida;
        });
      };
      return sql;
    }`,
  "drizzle-orm/neon-http": `
    import { drizzle as conPglite } from "${NM}/drizzle-orm/pglite/index.js";
    export function drizzle(_cliente, opciones) { return conPglite(globalThis.__pglite, opciones); }`,
};

function conExtension(ruta) {
  for (const cand of [ruta, `${ruta}.ts`, `${ruta}.tsx`, path.join(ruta, "index.ts")]) {
    if (statSync(cand, { throwIfNoEntry: false })?.isFile()) return cand;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier in VIRTUALES) return { url: `virtual:${specifier}`, shortCircuit: true };
  if (specifier.startsWith("@/")) {
    const ruta = conExtension(path.join(RAIZ, "src", specifier.slice(2)));
    if (ruta) return { url: pathToFileURL(ruta).href, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const ruta = conExtension(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
    if (ruta) return { url: pathToFileURL(ruta).href, shortCircuit: true };
  }
  // PGlite vive en la carpeta de herramientas (drizzle-orm/pglite lo pide).
  if (specifier.startsWith("@electric-sql/pglite")) {
    return next(specifier, { ...context, parentURL: pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "pglite", "package.json")).href });
  }
  // Paquetes de la app (exceljs, drizzle-orm, zod…) se buscan en su node_modules.
  if (!specifier.startsWith(".") && !specifier.startsWith("node:") && !specifier.includes(":")) {
    try {
      return await next(specifier, { ...context, parentURL: pathToFileURL(path.join(RAIZ, "package.json")).href });
    } catch {}
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.startsWith("virtual:")) return { format: "module", source: VIRTUALES[url.slice(8)], shortCircuit: true };
  return next(url, context);
}
