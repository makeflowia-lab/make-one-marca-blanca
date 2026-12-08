// Quién presta el servicio y es responsable de los datos personales. Lo usan el aviso de privacidad y
// los términos y condiciones. LLENA ESTOS DATOS CON LOS TUYOS antes de publicar (ver GUIA-INSTALACION.md)
// y pide a un abogado que revise los textos legales: son un modelo, no asesoría legal.

import { MARCA } from "@/config/marca";

export const PRESTADOR = {
  nombre: "Tu nombre completo o razón social",
  comercial: MARCA.empresa,
  rfc: "TU RFC",
  domicilio: "Tu domicilio fiscal completo",
  correo: "contacto@tu-dominio.com",
} as const;

/** Fecha de la versión vigente del aviso de privacidad y de los términos. */
export const VERSION_LEGAL = "1 de enero de 2027";
