import "server-only";
import nodemailer from "nodemailer";
import { MARCA } from "@/config/marca";

// Correo de envío de Make One: una cuenta de Gmail con contraseña de aplicación (Configuración).
export type Smtp = { usuario: string; contrasena: string };

function transporte(s: Smtp) {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    // Google muestra la contraseña de aplicación en grupos de cuatro; los espacios no son parte de ella.
    auth: { user: s.usuario, pass: s.contrasena.replace(/\s+/g, "") },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });
}

// Abre sesión sin mandar nada. Lanza si Gmail rechaza la cuenta (code "EAUTH") o no responde.
export async function comprobarCorreo(s: Smtp): Promise<void> {
  await transporte(s).verify();
}

export async function enviarCorreo(
  s: Smtp,
  m: { para: string[]; asunto: string; texto: string; adjunto?: { nombre: string; contenido: Buffer; tipo: string } },
): Promise<{ aceptados: string[]; rechazados: string[] }> {
  const info = await transporte(s).sendMail({
    from: { name: MARCA.empresa, address: s.usuario },
    to: m.para,
    subject: m.asunto,
    text: m.texto,
    attachments: m.adjunto ? [{ filename: m.adjunto.nombre, content: m.adjunto.contenido, contentType: m.adjunto.tipo }] : [],
  });
  return { aceptados: info.accepted.map(String), rechazados: info.rejected.map(String) };
}
