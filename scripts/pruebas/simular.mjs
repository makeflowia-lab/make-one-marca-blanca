// Loader de Node para probar el código real del servidor sin Next ni Clerk (regla global: sin Docker).
// Uso: node --experimental-loader ./scripts/pruebas/simular.mjs --env-file=.env.local scripts/pruebas/servidor.mjs
//
// - "server-only", "next/cache", "next/navigation", "next/server" y "@clerk/nextjs/server" se reemplazan por módulos
//   virtuales. El usuario de Clerk simulado se toma de globalThis.__clerkPrueba, que fija la prueba
//   en el hilo principal (donde se evalúan estos módulos, no en el hilo del loader).
// - "@/..." se resuelve a src/ y los imports sin extensión se reintentan con .ts, como hace TypeScript.
import { statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const VIRTUALES = {
  "server-only": "export {};",
  "next/cache": `
    globalThis.__revalidados ??= [];
    export function revalidatePath(p) { globalThis.__revalidados.push(p); }
  `,
  "next/navigation": `
    export function redirect(url) { const e = new Error("NEXT_REDIRECT " + url); e.redirigeA = url; throw e; }
    export function notFound() { const e = new Error("NEXT_NOT_FOUND"); e.noEncontrado = true; throw e; }
  `,
  // after() no corre la tarea: la guarda para que la prueba decida si la ejecuta (evita red en segundo plano).
  "next/server": `
    globalThis.__despues ??= [];
    export function after(tarea) { globalThis.__despues.push(tarea); }
  `,
  // Correo: no sale nada; cada envío queda en globalThis.__correos para revisarlo.
  nodemailer: `
    globalThis.__correos ??= [];
    export default {
      createTransport(opciones) {
        return {
          async verify() { return true; },
          async sendMail(m) { globalThis.__correos.push({ opciones, m }); return { messageId: "<prueba>", accepted: [].concat(m.to), rejected: [] }; },
        };
      },
    };
  `,
  "@clerk/nextjs/server": `
    export async function auth() { return { userId: globalThis.__clerkPrueba?.id ?? null }; }
    export async function currentUser() { return globalThis.__clerkPrueba ?? null; }
  `,
};

function conExtension(ruta) {
  for (const cand of [ruta, `${ruta}.ts`, `${ruta}.tsx`, path.join(ruta, "index.ts")]) {
    if (statSync(cand, { throwIfNoEntry: false })?.isFile()) return cand;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  // CORREO_REAL=1 deja pasar el nodemailer de verdad (para comprobar una cuenta o mandar un correo real).
  const real = specifier === "nodemailer" && process.env.CORREO_REAL === "1";
  if (specifier in VIRTUALES && !real) return { url: `virtual:${specifier}`, shortCircuit: true };
  if (specifier.startsWith("@/")) {
    const ruta = conExtension(path.join(RAIZ, "src", specifier.slice(2)));
    if (ruta) return { url: pathToFileURL(ruta).href, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const base = path.dirname(fileURLToPath(context.parentURL));
    const ruta = conExtension(path.resolve(base, specifier));
    if (ruta) return { url: pathToFileURL(ruta).href, shortCircuit: true };
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.startsWith("virtual:")) {
    return { format: "module", source: VIRTUALES[url.slice("virtual:".length)], shortCircuit: true };
  }
  return next(url, context);
}
