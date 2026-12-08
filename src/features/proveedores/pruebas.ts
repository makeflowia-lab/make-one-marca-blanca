import "server-only";
import { comprobarCorreo } from "@/features/correo/enviar";

export type ResultadoPrueba = { ok: boolean; mensaje: string };

// Comprobaciones gratuitas al guardar una llave. Solo para proveedores con `prueba: true`.
export async function probar(
  proveedorId: string,
  valores: Record<string, string>,
): Promise<ResultadoPrueba> {
  try {
    switch (proveedorId) {
      case "cloudflare_browser_run":
        return await probarCloudflare(valores.accountId, valores.apiToken);
      case "correo_gmail":
        return await probarCorreo(valores.usuario, valores.contrasena);
      default:
        return { ok: false, mensaje: "Este proveedor no tiene prueba automática." };
    }
  } catch (e) {
    const tiempo = e instanceof Error && e.name === "TimeoutError";
    return { ok: false, mensaje: tiempo ? "No respondió en 10 segundos." : "No se pudo conectar." };
  }
}

// Un token de Cloudflare puede ser de usuario o de cuenta; cada uno se verifica en su ruta.
async function probarCloudflare(accountId: string, apiToken: string): Promise<ResultadoPrueba> {
  const rutas = [
    "https://api.cloudflare.com/client/v4/user/tokens/verify",
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/tokens/verify`,
  ];
  for (const ruta of rutas) {
    const res = await fetch(ruta, { headers: { Authorization: `Bearer ${apiToken}` }, signal: AbortSignal.timeout(10_000) });
    const cuerpo = (await res.json().catch(() => null)) as { success?: boolean; result?: { status?: string } } | null;
    if (res.ok && cuerpo?.success && cuerpo.result?.status === "active") {
      return { ok: true, mensaje: "Token activo. El permiso de Browser Rendering se confirma en el primer análisis." };
    }
  }
  return { ok: false, mensaje: "Cloudflare no reconoce el token como activo." };
}

// Gmail: se abre sesión por SMTP sin mandar ningún correo.
async function probarCorreo(usuario: string, contrasena: string): Promise<ResultadoPrueba> {
  try {
    await comprobarCorreo({ usuario, contrasena });
    return { ok: true, mensaje: "Gmail aceptó el correo y la contraseña de aplicación." };
  } catch (e) {
    const rechazo = (e as { code?: string }).code === "EAUTH";
    return { ok: false, mensaje: rechazo ? "Gmail rechazó el correo o la contraseña de aplicación." : "No se pudo conectar con Gmail." };
  }
}
