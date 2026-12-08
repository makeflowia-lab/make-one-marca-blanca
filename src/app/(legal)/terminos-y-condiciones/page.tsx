import type { Metadata } from "next";
import Link from "next/link";
import { Seccion } from "@/features/legal/Seccion";
import { PRESTADOR, VERSION_LEGAL } from "@/shared/lib/prestador";
import { MARCA } from "@/config/marca";

// Términos y condiciones de Make One. Redactados el 27-oct-2026 por encargo del dueño (kit legal,
// ronda 2), a partir del modelo del Portal Municipal, adaptados a lo que Make One es hoy: una
// herramienta interna, sin planes ni cobro en línea, que comparte informes por enlace. El tope de
// responsabilidad y el aviso de 15 días son los del modelo. Conviene que lo revise un abogado.

export const metadata: Metadata = { title: "Términos y condiciones", description: `Condiciones de uso de Make One, de ${PRESTADOR.comercial}.` };

const correo = <a href={`mailto:${PRESTADOR.correo}`}>{PRESTADOR.correo}</a>;

export default function TerminosYCondiciones() {
  return (
    <>
      <section className="cover" aria-labelledby="t-cover">
        <div className="cover__kicker">Términos y condiciones</div>
        <h1 id="t-cover">Términos y condiciones de Make One</h1>
        <p className="cover__place">
          Make One, de {PRESTADOR.comercial}. Última actualización: {VERSION_LEGAL}.
        </p>
      </section>

      <Seccion id="prestador" n="01" etiqueta="Prestador" titulo="Quién presta el servicio">
        <p className="intro">
          El servicio lo presta <strong>{PRESTADOR.nombre}</strong>, persona física que actúa por su propio derecho, con el nombre comercial <strong>{PRESTADOR.comercial}</strong>, RFC {PRESTADOR.rfc}, con domicilio en {PRESTADOR.domicilio}.
          Contacto: {correo}.
        </p>
        <p className="intro">
          Al entrar a Make One, cada persona del equipo acepta estos términos y el <Link href="/aviso-de-privacidad">aviso de privacidad</Link>. A quien recibe un informe, estos términos le explican qué es y qué alcance tiene.
        </p>
      </Seccion>

      <Seccion id="servicio" n="02" etiqueta="Servicio" titulo="Qué es Make One">
        <p className="intro">
          Make One es una herramienta de uso interno de {PRESTADOR.comercial} que diagnostica la captación digital de un negocio local: lo ubica en datos públicos (el DENUE del INEGI y Overture Maps), lo compara con los negocios más cercanos
          de su giro que publican sitio web, lee su sitio y arma un informe con evidencia, fortalezas, oportunidades y un plan de acción. El informe se comparte con el negocio por enlace o en PDF por correo. No usa datos de Google Maps.
        </p>
      </Seccion>

      <Seccion id="cuentas" n="03" etiqueta="Cuentas" titulo="Cuentas y acceso">
        <ul className="dash">
          <li>Sólo entra el equipo de {PRESTADOR.comercial}. El dueño invita a cada persona desde Configuración con su correo, y se entra con esa cuenta de Google. Por excepción, el dueño puede abrir el acceso hasta una fecha fijada; a esa hora se cierra solo y salen quienes entraron sin invitación.</li>
          <li>Cada persona cuida el acceso a su cuenta de Google. El dueño puede quitar a alguien del equipo en cualquier momento.</li>
          <li>Un informe no pide cuenta: se abre con su enlace mientras está publicado.</li>
        </ul>
      </Seccion>

      <Seccion id="pago" n="04" etiqueta="Precio" titulo="Precio y pago">
        <ul className="dash">
          <li>Make One no se vende ni se cobra: no tiene planes ni pagos en línea.</li>
          <li>Recibir y leer un informe no tiene costo ni obliga a contratar nada.</li>
          <li>
            Si el negocio quiere contratar lo que propone su informe (sección «Propuesta»), se acuerda aparte con {PRESTADOR.comercial}, escribiendo a {correo} o por el WhatsApp del informe, con su precio y su alcance. Cuando el cobro en
            línea esté disponible, se hará con Mercado Pago.
          </li>
        </ul>
      </Seccion>

      <Seccion id="baja" n="05" etiqueta="Baja" titulo="Baja y retiro de un informe">
        <ul className="dash">
          <li>Una persona del equipo puede dejar de usar Make One cuando quiera; el dueño la quita del equipo en Configuración.</li>
          <li>Un negocio puede pedirnos en cualquier momento, escribiendo a {correo}, que retiremos su informe, que borremos su expediente o que no volvamos a diagnosticarlo ni a contactarlo.</li>
          <li>Como Make One no cobra, no hay cobros que cancelar.</li>
        </ul>
      </Seccion>

      <Seccion id="equipo" n="06" etiqueta="Equipo" titulo="Lo que anota el equipo">
        <ul className="dash">
          <li>Quien anota notas, datos capturados a mano o el enlace a una demo responde por que sean correctos. Las notas se limitan a lo que sirve para el diagnóstico: no se anotan datos de salud ni datos de los pacientes o clientes del negocio.</li>
          <li>Ningún hallazgo se comparte sin que una persona lo revise y lo apruebe.</li>
        </ul>
      </Seccion>

      <Seccion id="informe" n="07" etiqueta="Informe" titulo="Qué es y qué no es un informe">
        <ul className="dash">
          <li>Es un diagnóstico hecho con datos públicos y con lo que el sitio del negocio mostraba en la fecha que se indica. Cada dato dice de dónde sale y cuándo se tomó, y lo inferido se marca como hipótesis.</li>
          <li>No da una calificación global, no es asesoría legal y no garantiza resultados, posiciones en buscadores ni ventas. Lo que no pudimos ver se dice en su sección «Método».</li>
          <li>Las decisiones que el negocio tome a partir del informe son suyas.</li>
        </ul>
      </Seccion>

      <Seccion id="soporte" n="08" etiqueta="Soporte" titulo="Disponibilidad y soporte">
        <ul className="dash">
          <li>
            Hacemos lo razonablemente posible para que Make One y los informes estén disponibles siempre, pero puede haber interrupciones por mantenimiento o por fallas de los proveedores en los que se apoya (alojamiento, base de datos,
            entrada, mapa, análisis de sitios o correo). No se garantiza un nivel de servicio.
          </li>
          <li>El soporte se da por correo electrónico, en {correo}, en días hábiles.</li>
        </ul>
      </Seccion>

      <Seccion id="datos" n="09" etiqueta="Datos" titulo="Los datos">
        <p className="intro">
          Los datos del equipo, de los negocios y de quien abre un informe se tratan según el <Link href="/aviso-de-privacidad">aviso de privacidad</Link>.
        </p>
      </Seccion>

      <Seccion id="propiedad" n="10" etiqueta="Propiedad" titulo="Propiedad intelectual">
        <ul className="dash">
          <li>El programa, su diseño, su método y sus textos son de {PRESTADOR.comercial}. Tener acceso da derecho a usarlo mientras dure; no a copiarlo, modificarlo ni revenderlo.</li>
          <li>El negocio puede guardar, imprimir y usar su informe para sí.</li>
          <li>
            Los datos públicos se citan con su fuente (INEGI, DENUE; Overture Maps Foundation; © OpenStreetMap contributors, © CARTO) y siguen sujetos a sus propias licencias. Las capturas y los textos del sitio de cada negocio que aparecen como
            evidencia siguen siendo de su titular: se muestran sólo para documentar el diagnóstico. Si considera que algo de un informe afecta sus derechos, escríbanos a {correo} y lo revisamos.
          </li>
        </ul>
      </Seccion>

      <Seccion id="responsabilidad" n="11" etiqueta="Responsabilidad" titulo="Responsabilidad">
        <ul className="dash">
          <li>No respondemos por daños indirectos ni por las decisiones que se tomen a partir de un informe.</li>
          <li>Nuestra responsabilidad total por cualquier reclamación relacionada con el servicio no excederá lo que se haya pagado por él en los tres meses anteriores, salvo que la ley disponga otra cosa.</li>
        </ul>
      </Seccion>

      <Seccion id="uso" n="12" etiqueta="Uso" titulo="Uso permitido">
        <ul className="dash">
          <li>El equipo usa Make One sólo para los diagnósticos de {PRESTADOR.comercial}. No se permite usarlo para fines ilícitos, saltarse los controles de acceso ni saturar la plataforma o los sitios de terceros.</li>
          <li>Si una cuenta hace un uso indebido, el dueño puede quitarle el acceso.</li>
        </ul>
      </Seccion>

      <Seccion id="cambios" n="13" etiqueta="Cambios" titulo="Cambios a estos términos">
        <p className="intro">Si cambiamos estos términos, publicaremos aquí la nueva versión con su fecha. Si el cambio es importante, se lo avisaremos al equipo con al menos 15 días de anticipación.</p>
      </Seccion>

      <Seccion id="ley" n="14" etiqueta="Ley" titulo="Ley aplicable">
        <p className="intro">Estos términos se rigen por las leyes de México. Para cualquier controversia, las partes se someten a los tribunales competentes de {MARCA.jurisdiccion}.</p>
      </Seccion>
    </>
  );
}
