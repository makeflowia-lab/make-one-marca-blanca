import "server-only";
import { promises as dns } from "node:dns";
import { isIP } from "node:net";

// Lectura de sitios de terceros desde el servidor sin dejar que alcance la red interna (SSRF). Las
// direcciones las escribe el operador o vienen de datos abiertos y de los enlaces de cada sitio, así
// que antes de cada petición:
// - solo http o https, en los puertos 80 y 443;
// - el nombre se resuelve y se rechaza si alguna de sus direcciones es local, privada o reservada
//   (loopback, 10/8, 172.16/12, 192.168/16, 169.254/16, 100.64/10, 0/8, multicast; en IPv6 ::1,
//   fc00::/7, fe80::/10 y las IPv4 metidas en IPv6 como ::ffff:a.b.c.d);
// - las redirecciones se siguen a mano (máximo 5) y cada salto se revisa igual.
// Un sitio público normal se lee igual que con fetch.
//
// Límite conocido: fetch vuelve a resolver el nombre al conectarse. Un DNS hecho a propósito para
// cambiar de respuesta entre las dos consultas (DNS rebinding) no se cubre aquí; cerrarlo pide fijar
// la IP en la conexión (un dispatcher de undici), que el proyecto no trae como dependencia.

export const MAX_REDIRECCIONES = 5;
const REDIRECCIONES = new Set([301, 302, 303, 307, 308]);

// Errores con la forma de los de fetch (TypeError con `cause.code`): quien ya traduce los errores de
// red (sitio.ts, rastreo.ts) los trata igual. DESTINO_BLOQUEADO = no es un sitio público.
function falla(code: string, mensaje: string): TypeError {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(mensaje), { code }) });
}

function ipv4Interna(ip: string): boolean {
  const [a, b, c] = ip.split(".").map(Number);
  return (
    a === 0 || // 0.0.0.0/8
    a === 10 || // 10/8
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
    (a === 169 && b === 254) || // enlace local (metadatos de nubes)
    (a === 172 && b >= 16 && b <= 31) || // 172.16/12
    (a === 192 && b === 168) || // 192.168/16
    (a === 192 && b === 0 && c === 0) || // 192.0.0/24 (IETF)
    (a === 198 && (b === 18 || b === 19)) || // 198.18/15 (pruebas de red)
    a >= 224 // multicast, reservadas y 255.255.255.255
  );
}

// "::ffff:127.0.0.1" o "fe80::1%eth0" → 8 grupos de 16 bits.
function gruposIpv6(ip: string): number[] {
  let s = ip.split("%")[0].toLowerCase();
  let cola: number[] = [];
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number);
    cola = [(a << 8) | b, (c << 8) | d];
    s = s.slice(0, -v4[0].length);
    if (s.endsWith(":") && !s.endsWith("::")) s = s.slice(0, -1);
  }
  const partido = s.split("::");
  const cabeza = partido[0] ? partido[0].split(":") : [];
  const resto = partido.length > 1 && partido[1] ? partido[1].split(":") : [];
  const ceros = partido.length > 1 ? Array(Math.max(0, 8 - cola.length - cabeza.length - resto.length)).fill("0") : [];
  return [...[...cabeza, ...ceros, ...resto].map((x) => parseInt(x, 16)), ...cola];
}

function ipv6Interna(ip: string): boolean {
  const g = gruposIpv6(ip);
  if (g.length !== 8 || g.some((x) => !Number.isFinite(x))) return true; // no se entiende: no se visita
  const v4 = (alto: number, bajo: number) => `${alto >> 8}.${alto & 255}.${bajo >> 8}.${bajo & 255}`;
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    // ::, ::1, ::ffff:a.b.c.d (mapeada) y ::a.b.c.d (compatible): manda la IPv4 de adentro.
    return g[5] === 0 && g[6] === 0 && g[7] <= 1 ? true : ipv4Interna(v4(g[6], g[7]));
  }
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return ipv4Interna(v4(g[6], g[7])); // NAT64
  if (g[0] === 0x2002) return ipv4Interna(v4(g[1], g[2])); // 6to4
  return (
    (g[0] & 0xfe00) === 0xfc00 || // fc00::/7 (privadas)
    (g[0] & 0xffc0) === 0xfe80 || // fe80::/10 (enlace local)
    (g[0] & 0xffc0) === 0xfec0 || // fec0::/10 (sitio local, obsoleta)
    (g[0] & 0xff00) === 0xff00 // multicast
  );
}

export function esDireccionInterna(ip: string): boolean {
  const tipo = isIP(ip);
  if (tipo === 4) return ipv4Interna(ip);
  if (tipo === 6) return ipv6Interna(ip);
  return true;
}

// La consulta de DNS no recibe la señal de fetch: se corta igual cuando se acaba el tiempo.
function conSenal<T>(promesa: Promise<T>, senal?: AbortSignal | null): Promise<T> {
  if (!senal) return promesa;
  if (senal.aborted) return Promise.reject(senal.reason);
  return new Promise<T>((resolver, rechazar) => {
    const abortar = () => rechazar(senal.reason);
    senal.addEventListener("abort", abortar, { once: true });
    promesa.then(
      (v) => (senal.removeEventListener("abort", abortar), resolver(v)),
      (e) => (senal.removeEventListener("abort", abortar), rechazar(e)),
    );
  });
}

// ¿Se puede visitar esta dirección desde el servidor? Lanza si no (o si el dominio no existe).
export async function comprobarDestino(url: URL, senal?: AbortSignal | null): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw falla("DESTINO_BLOQUEADO", "Solo se leen direcciones http o https.");
  if (url.port && url.port !== "80" && url.port !== "443") throw falla("DESTINO_BLOQUEADO", "Solo se leen los puertos 80 y 443.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let direcciones: string[];
  if (isIP(host)) direcciones = [host];
  else {
    try {
      direcciones = (await conSenal(dns.lookup(host, { all: true }), senal)).map((d) => d.address);
    } catch (e) {
      if (e instanceof Error && e.name === "TimeoutError") throw e;
      throw new TypeError("fetch failed", { cause: e }); // ENOTFOUND y compañía, como los da fetch
    }
  }
  if (!direcciones.length || direcciones.some(esDireccionInterna)) throw falla("DESTINO_BLOQUEADO", "La dirección no es de un sitio público.");
}

// fetch para sitios de terceros. Con redirect: "manual" devuelve la primera respuesta tal cual (ya
// revisado su destino); si no, sigue hasta MAX_REDIRECCIONES saltos revisando cada uno.
export async function fetchPublico(direccion: string, init: RequestInit = {}): Promise<Response> {
  const manual = init.redirect === "manual";
  let url = new URL(direccion);
  for (let saltos = 0; ; saltos++) {
    await comprobarDestino(url, init.signal);
    const res = await fetch(url, { ...init, redirect: "manual" });
    const siguiente = res.headers.get("location");
    if (manual || !REDIRECCIONES.has(res.status) || !siguiente) return res;
    await res.body?.cancel().catch(() => {});
    if (saltos >= MAX_REDIRECCIONES) throw falla("DEMASIADAS_REDIRECCIONES", "El sitio redirige demasiadas veces.");
    try {
      url = new URL(siguiente, url);
    } catch {
      throw falla("REDIRECCION_INVALIDA", "El sitio redirige a una dirección inválida.");
    }
  }
}
