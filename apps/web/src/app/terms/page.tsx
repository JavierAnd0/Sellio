import type { Metadata } from 'next';
import Link from 'next/link';

import { PLAN_PRICE_COP } from '@sellio/domain';

import { LegalPage, LegalSection, LegalValue } from '@/components/legal/legal-page';
import { LEGAL, SIC_URL } from '@/lib/legal';
import { TRIAL_DAYS } from '@/lib/trial';

export const metadata: Metadata = {
  title: 'Términos y condiciones',
  description: 'Condiciones de uso de Sellio para los comercios: planes, pagos, retracto, datos de los clientes y atención.',
};

const cop = (n: number) => `$${n.toLocaleString('es-CO')} COP`;

function vatNote(): React.ReactNode {
  if (LEGAL.pricesIncludeVat === true) return 'Los precios incluyen IVA.';
  if (LEGAL.pricesIncludeVat === false) return 'A los precios se les suma el IVA, que se muestra antes de pagar.';
  return <LegalValue value={null} label="si los precios incluyen IVA" />;
}

export default function TermsPage() {
  return (
    <LegalPage
      title="Términos y condiciones"
      other={{ href: '/privacy', label: 'Política de datos' }}
      intro={
        <p>
          Estos términos regulan el uso de Sellio por parte de los comercios. Al crear una cuenta los aceptas. Si no estás
          de acuerdo, no uses el servicio.
        </p>
      }
    >
      <LegalSection id="proveedor" title="1. Quién presta el servicio">
        <ul>
          <li>
            Razón social: <LegalValue value={LEGAL.legalName} label="razón social" />
          </li>
          <li>
            NIT: <LegalValue value={LEGAL.nit} label="NIT" />
          </li>
          <li>
            Dirección de notificación judicial: <LegalValue value={LEGAL.address} label="dirección" />,{' '}
            <LegalValue value={LEGAL.city} label="ciudad" />
          </li>
          <li>
            Teléfono: <LegalValue value={LEGAL.phone} label="teléfono" />
          </li>
          <li>
            Correo: <LegalValue value={LEGAL.email} label="correo" />
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="servicio" title="2. Qué es Sellio">
        <p>
          Sellio permite a un comercio crear una tarjeta de sellos o puntos con su marca. Sus clientes la guardan en
          Apple Wallet o Google Wallet, o la abren en la web, y suman sellos al visitar el negocio. El comercio define los
          premios y es quien los entrega: Sellio no vende ni garantiza esos premios.
        </p>
      </LegalSection>

      <LegalSection id="cuenta" title="3. Tu cuenta">
        <ul>
          <li>Debes ser mayor de edad y dar datos ciertos sobre ti y tu negocio.</li>
          <li>
            Cuidas tu contraseña y respondes por lo que se haga desde tu cuenta, también por los cajeros que invites.
          </li>
          <li>Puedes borrar la cuenta cuando quieras desde Configuración, en Eliminar cuenta. El borrado no se puede deshacer.</li>
        </ul>
      </LegalSection>

      <LegalSection id="planes" title="4. Planes y pagos">
        <ul>
          <li>Free: gratis.</li>
          <li>Basic: {cop(PLAN_PRICE_COP.basic)} al mes.</li>
          <li>Elite: {cop(PLAN_PRICE_COP.elite)} al mes.</li>
        </ul>
        <p>{vatNote()}</p>
        <p>
          Las cuentas nuevas tienen {TRIAL_DAYS} días de prueba con las funciones de Elite, sin pedir tarjeta. Al terminar
          la prueba la cuenta pasa al plan Free si no has pagado otro.
        </p>
        <p>
          En la web el pago se hace con Wompi (tarjeta, PSE y los demás medios que Wompi ofrezca) y cada pago activa el
          plan por 30 días. En la app de iPhone el pago se hace con App Store y aplican las condiciones de Apple para
          renovar o cancelar. Antes de pagar verás el plan, el precio total y el medio de pago.
        </p>
        <p>
          Si dejas de pagar, la cuenta vuelve al plan Free al final del periodo pagado. Tus tarjetas y clientes no se
          borran, pero se aplican los límites del plan Free.
        </p>
      </LegalSection>

      <LegalSection id="retracto" title="5. Derecho de retracto">
        <p>
          Según el artículo 47 de la Ley 1480 de 2011, puedes retractarte de una compra hecha por internet dentro de los
          5 días hábiles siguientes a la compra. Para hacerlo, escribe a <LegalValue value={LEGAL.email} label="correo" />{' '}
          con el correo de tu cuenta y la fecha del pago. Te devolvemos el dinero en máximo 15 días calendario, al mismo
          medio con que pagaste.
        </p>
        <p>
          Los pagos hechos con App Store se reembolsan a través de Apple, en reportaproblem.apple.com.
        </p>
      </LegalSection>

      <LegalSection id="datos" title="6. Datos de tus clientes">
        <p>
          Tú eres el Responsable de los datos de tus clientes y Sellio es tu Encargado, en los términos de la Ley 1581 de
          2012. Esto implica que:
        </p>
        <ul>
          <li>Debes usar esos datos solo para tu programa de lealtad y respetar los derechos de tus clientes.</li>
          <li>
            Sellio pide la autorización de tus clientes en tu nombre al inscribirlos, y trata sus datos según la{' '}
            <Link href="/privacy">Política de tratamiento de datos</Link>.
          </li>
          <li>Debes atender o remitirnos las consultas y reclamos que tus clientes te hagan sobre sus datos.</li>
        </ul>
      </LegalSection>

      <LegalSection id="uso" title="7. Uso permitido">
        <p>No puedes usar Sellio para:</p>
        <ul>
          <li>Ofrecer premios que no vas a entregar o engañar a tus clientes.</li>
          <li>Publicar contenido ilegal o marcas y logos que no te pertenecen.</li>
          <li>Enviar mensajes no autorizados a los clientes inscritos.</li>
          <li>Intentar acceder a datos de otros comercios o afectar el funcionamiento del servicio.</li>
        </ul>
        <p>Si incumples estas reglas podemos suspender la cuenta, previo aviso por correo salvo en casos graves.</p>
      </LegalSection>

      <LegalSection id="contenido" title="8. Tu marca y tu contenido">
        <p>
          El logo, el nombre y los textos de tu negocio siguen siendo tuyos. Nos das permiso para mostrarlos en tus
          tarjetas, en los pases de Wallet y en las páginas de tu programa mientras uses Sellio. En los planes que lo
          incluyen, las tarjetas muestran el texto «Hecho con Sellio».
        </p>
      </LegalSection>

      <LegalSection id="disponibilidad" title="9. Disponibilidad">
        <p>
          Trabajamos para que Sellio esté disponible siempre, pero puede haber interrupciones por mantenimiento o por
          fallas de terceros, como Apple, Google o el medio de pago. Te avisaremos de los mantenimientos planeados.
        </p>
      </LegalSection>

      <LegalSection id="cambios" title="10. Cambios a estos términos">
        <p>
          Si cambiamos estos términos o los precios, te avisaremos por correo al menos 15 días antes. Los cambios de
          precio no aplican al periodo que ya pagaste.
        </p>
      </LegalSection>

      <LegalSection id="pqr" title="11. Peticiones, quejas y reclamos">
        <p>
          Escribe a <LegalValue value={LEGAL.email} label="correo" />. Te respondemos con un número de radicado y la
          fecha y hora en que recibimos tu solicitud.
        </p>
        <p>
          También puedes acudir a la Superintendencia de Industria y Comercio, autoridad de protección al consumidor en
          Colombia: <a href={SIC_URL}>www.sic.gov.co</a>.
        </p>
      </LegalSection>

      <LegalSection id="ley" title="12. Ley aplicable">
        <p>
          Estos términos se rigen por las leyes de Colombia, en especial la Ley 1480 de 2011 (Estatuto del Consumidor),
          la Ley 527 de 1999 (comercio electrónico) y la Ley 1581 de 2012 (datos personales).
        </p>
      </LegalSection>
    </LegalPage>
  );
}
