import { z } from "zod";
import { obtenerSesion } from "@/features/cuenta/sesion";
import { cargarExpediente } from "@/features/diagnosticos/expediente";
import { folio } from "@/features/diagnosticos/formato";
import { leerCredencial } from "@/features/proveedores/servicio";
import { origenPublico, pdfDelInforme } from "@/features/informe/pdf";
import { enviarCorreo } from "@/features/correo/enviar";
import { diaMexico, liberarUso, reservarUso } from "@/features/costos/uso";

// "Enviar PDF por correo": genera el PDF del informe publicado y lo manda adjunto desde el correo
// de envío configurado. Solo para el equipo, desde el expediente: el dueño y los operadores
// invitados. Quien entró con el acceso abierto (sin invitación) no manda correos desde la cuenta de
// la empresa.
export const maxDuration = 120;

const MAX_DESTINATARIOS = 5;
// Tope diario de envíos por organización (día de México). La misma cuenta de Gmail atiende el
// formulario de tu sitio web; Gmail corta alrededor de 500 destinatarios al día.
const MAX_ENVIOS_DIA = 40;
const Pedido = z.object({
  para: z.string().trim().min(3, "Escribe a quién se envía.").max(400),
  asunto: z.string().trim().min(3, "Escribe el asunto.").max(160),
  mensaje: z.string().trim().max(3000),
});

const SIN_PDF = {
  sin_llave: "Falta la llave de Cloudflare, que es la que arma el PDF. Se pone en Configuración.",
  local: "El PDF solo se arma desde la dirección pública de Make One.",
  fallo: "No se pudo armar el PDF. Intenta de nuevo.",
};

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesion();
  if (!sesion) return Response.json({ error: "Sin acceso" }, { status: 403 });
  if (sesion.accesoAbierto) {
    return Response.json({ error: "Con el acceso abierto no se envían correos desde la cuenta de la empresa. Pide al dueño una invitación." }, { status: 403 });
  }
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Expediente inválido" }, { status: 400 });
  const leido = Pedido.safeParse(await req.json().catch(() => null));
  if (!leido.success) return Response.json({ error: leido.error.issues[0]?.message ?? "Datos inválidos" }, { status: 400 });

  const para = [...new Set(leido.data.para.split(/[\s,;]+/).filter(Boolean).map((c) => c.toLowerCase()))];
  const malo = para.find((c) => !z.email().safeParse(c).success);
  if (malo) return Response.json({ error: `«${malo}» no es un correo válido.` }, { status: 400 });
  if (para.length > MAX_DESTINATARIOS) return Response.json({ error: `Máximo ${MAX_DESTINATARIOS} destinatarios por envío.` }, { status: 400 });

  const e = await cargarExpediente({ organizacionId: sesion.organizacionId, id });
  if (!e) return Response.json({ error: "Expediente no encontrado" }, { status: 404 });
  if (e.d.status !== "publicado" || !e.d.shareToken) return Response.json({ error: "Publica el informe antes de enviarlo." }, { status: 409 });

  const smtp = await leerCredencial(sesion.organizacionId, "correo_gmail");
  if (!smtp?.usuario || !smtp.contrasena) return Response.json({ error: "Falta el correo de envío. Se pone en Configuración." }, { status: 409 });

  // El tope diario es para los operadores; el dueño manda lo que necesite (Gmail pone su propio límite).
  const dia = diaMexico();
  const conTope = sesion.rol !== "dueno";
  if (conTope && !(await reservarUso(sesion.organizacionId, "correo_gmail", "envios", MAX_ENVIOS_DIA, dia))) {
    return Response.json({ error: `Hoy ya salieron ${MAX_ENVIOS_DIA} correos desde la cuenta de la empresa (tope diario). Mañana se puede enviar de nuevo.` }, { status: 429 });
  }
  // Lo que no llega a salir no gasta el tope del día.
  const devolverLugar = () => (conTope ? liberarUso(sesion.organizacionId, "correo_gmail", "envios", dia).catch(() => {}) : Promise.resolve());

  // El enlace del correo y el PDF salen de la dirección pública fija, no del host de la petición.
  const origen = origenPublico();
  const r = await pdfDelInforme(e.d.shareToken, sesion.organizacionId);
  if (!r.pdf) {
    await devolverLugar();
    return Response.json({ error: SIN_PDF[r.motivo] }, { status: r.motivo === "fallo" ? 502 : 409 });
  }

  try {
    const envio = await enviarCorreo(
      { usuario: smtp.usuario, contrasena: smtp.contrasena },
      {
        para,
        asunto: leido.data.asunto,
        texto: `${leido.data.mensaje}\n\nInforme en línea: ${origen}/informe/${e.d.shareToken}`.trim(),
        adjunto: { nombre: `diagnostico-${folio(e.d.folio).toLowerCase()}.pdf`, contenido: r.pdf, tipo: "application/pdf" },
      },
    );
    if (!envio.aceptados.length) {
      await devolverLugar();
      return Response.json({ error: "El servidor de correo no aceptó a ningún destinatario." }, { status: 502 });
    }
    const sinEntregar = envio.rechazados.length ? ` No se aceptó: ${envio.rechazados.join(", ")}.` : "";
    return Response.json({ mensaje: `Enviado a ${envio.aceptados.join(", ")} desde ${smtp.usuario}, con el PDF adjunto.${sinEntregar}` });
  } catch (err) {
    await devolverLugar();
    const rechazo = (err as { code?: string }).code === "EAUTH";
    return Response.json(
      { error: rechazo ? "Gmail rechazó el correo de envío. Revisa la contraseña de aplicación en Configuración." : "No se pudo enviar el correo. Intenta de nuevo." },
      { status: 502 },
    );
  }
}
