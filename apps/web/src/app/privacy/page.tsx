import type { Metadata } from 'next';

import { LegalPage, LegalSection, LegalValue } from '@/components/legal/legal-page';
import { LEGAL, SIC_URL } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Política de tratamiento de datos',
  description: 'Cómo Sellio recoge, usa y protege los datos de los comercios y de sus clientes, según la Ley 1581 de 2012.',
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Política de tratamiento de datos personales"
      other={{ href: '/terms', label: 'Términos y condiciones' }}
      intro={
        <p>
          Esta política explica qué datos personales trata Sellio, para qué y cómo puedes ejercer tus derechos. Sigue la
          Ley 1581 de 2012 y el Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015.
        </p>
      }
    >
      <LegalSection id="responsable" title="1. Quién es el responsable">
        <ul>
          <li>
            Razón social: <LegalValue value={LEGAL.legalName} label="razón social" />
          </li>
          <li>
            NIT: <LegalValue value={LEGAL.nit} label="NIT" />
          </li>
          <li>
            Domicilio: <LegalValue value={LEGAL.city} label="ciudad" />
          </li>
          <li>
            Dirección: <LegalValue value={LEGAL.address} label="dirección" />
          </li>
          <li>
            Teléfono: <LegalValue value={LEGAL.phone} label="teléfono" />
          </li>
          <li>
            Correo para datos personales: <LegalValue value={LEGAL.email} label="correo" />
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="roles" title="2. A quién aplica">
        <p>Sellio trata datos de dos grupos de personas y su papel es distinto en cada caso:</p>
        <ul>
          <li>
            <strong>Comercios que usan Sellio</strong> (dueños, administradores y cajeros): Sellio es el{' '}
            <strong>Responsable</strong> del tratamiento.
          </li>
          <li>
            <strong>Clientes de esos comercios</strong>, que se inscriben a una tarjeta de sellos o puntos: el comercio es
            el <strong>Responsable</strong> y Sellio es el <strong>Encargado</strong>. Sellio trata esos datos por cuenta
            del comercio y solo para prestarle el servicio.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="datos" title="3. Qué datos tratamos">
        <p>
          <strong>De los comercios:</strong> nombre, correo, contraseña (guardada cifrada, nunca en texto plano), nombre
          y datos del negocio, logo, plan contratado e historial de pagos. Los datos de la tarjeta o cuenta con que pagas
          los recibe el medio de pago (Wompi o App Store); Sellio no los ve ni los guarda.
        </p>
        <p>
          <strong>De los clientes de los comercios:</strong> nombre, número de celular, número de miembro, sellos o
          puntos, premios canjeados y fechas de visita. Si el cliente guarda su tarjeta en Apple Wallet o Google Wallet,
          también el identificador que el teléfono envía para recibir las actualizaciones del pase.
        </p>
        <p>
          <strong>Datos técnicos:</strong> dirección IP y datos del navegador, que se usan para frenar abusos en el
          registro de visitas y para encontrar errores.
        </p>
        <p>
          No pedimos datos sensibles, como salud, origen étnico u orientación política. Tampoco ofrecemos el servicio a
          menores de edad sin la autorización de su representante legal.
        </p>
      </LegalSection>

      <LegalSection id="finalidades" title="4. Para qué los usamos">
        <ul>
          <li>Crear y administrar la cuenta del comercio, y cobrar el plan contratado.</li>
          <li>Llevar la cuenta de sellos o puntos de cada cliente y mostrar su tarjeta en la web y en Wallet.</li>
          <li>Avisar al cliente, por el pase de Wallet, cuando cambia su saldo o tiene un premio disponible.</li>
          <li>Enviar al comercio correos sobre su cuenta: verificación, contraseña, pagos y cambios del servicio.</li>
          <li>Dar al comercio estadísticas de visitas de su propio programa.</li>
          <li>Proteger el servicio contra fraude y abuso, y corregir errores.</li>
          <li>Cumplir obligaciones legales y atender requerimientos de autoridades.</li>
        </ul>
        <p>No vendemos datos personales ni los usamos para publicidad de terceros.</p>
      </LegalSection>

      <LegalSection id="autorizacion" title="5. Autorización">
        <p>
          El comercio autoriza el tratamiento de sus datos al crear la cuenta. El cliente de un comercio lo autoriza al
          inscribirse a la tarjeta: debe marcar la casilla de autorización antes de sumar su primer sello. Guardamos la prueba de esa autorización.
        </p>
      </LegalSection>

      <LegalSection id="derechos" title="6. Tus derechos">
        <p>Como titular de los datos tienes derecho a:</p>
        <ol>
          <li>Conocer, actualizar y rectificar tus datos.</li>
          <li>Pedir prueba de la autorización que diste.</li>
          <li>Saber, si lo pides, qué uso se les ha dado.</li>
          <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC).</li>
          <li>
            Revocar la autorización o pedir que se borren tus datos, cuando no exista un deber legal o contractual de
            conservarlos.
          </li>
          <li>Acceder gratis a tus datos.</li>
        </ol>
        <p>
          El comercio puede borrar su cuenta desde Configuración, en Eliminar cuenta. Eso borra el negocio, sus tarjetas
          y los datos de sus clientes.
        </p>
      </LegalSection>

      <LegalSection id="procedimiento" title="7. Cómo ejercerlos">
        <p>
          Escribe a <LegalValue value={LEGAL.email} label="correo" /> con tu nombre, tu celular o correo, el comercio
          (si eres cliente de uno) y lo que pides.
        </p>
        <ul>
          <li>
            <strong>Consultas</strong> (qué datos tenemos y cómo los usamos): respondemos en máximo 10 días hábiles. Si
            no alcanzamos, te avisamos el motivo y respondemos en máximo 5 días hábiles más.
          </li>
          <li>
            <strong>Reclamos</strong> (corregir, actualizar, borrar o revocar): respondemos en máximo 15 días hábiles. Si
            no alcanzamos, te avisamos el motivo y respondemos en máximo 8 días hábiles más. Si al reclamo le falta
            información, te la pedimos dentro de los 5 días siguientes; si no la envías en 2 meses, se entiende que
            desististe.
          </li>
          <li>
            Si eres cliente de un comercio y nos escribes a nosotros, pasamos tu reclamo al comercio en máximo 2 días
            hábiles y te avisamos.
          </li>
        </ul>
        <p>
          Antes de acudir a la <a href={SIC_URL}>SIC</a> debes haber presentado tu consulta o reclamo ante el
          Responsable.
        </p>
      </LegalSection>

      <LegalSection id="terceros" title="8. Con quién compartimos datos">
        <p>Usamos estos proveedores para prestar el servicio. Tratan los datos por cuenta nuestra y solo para eso:</p>
        <ul>
          <li>Supabase: base de datos, inicio de sesión y almacenamiento de archivos.</li>
          <li>Resend: envío de correos.</li>
          <li>Sentry: registro de errores.</li>
          <li>Cloudflare Turnstile: verificación contra bots en el registro de visitas.</li>
          <li>Wompi y App Store: cobro de los planes.</li>
          <li>Apple Wallet y Google Wallet: guardar y actualizar los pases de los clientes.</li>
        </ul>
        <p>
          Algunos de estos proveedores tienen servidores fuera de Colombia, por ejemplo en Estados Unidos. Esa
          transmisión internacional se hace para ejecutar el servicio y con proveedores que se obligan a proteger los
          datos, como piden el artículo 26 de la Ley 1581 y el artículo 25 del Decreto 1377.
        </p>
      </LegalSection>

      <LegalSection id="comercios" title="9. Obligaciones de Sellio como encargado">
        <p>Con los datos de los clientes de cada comercio, Sellio se obliga a:</p>
        <ul>
          <li>Tratarlos solo para prestar el servicio al comercio y según sus instrucciones.</li>
          <li>Mantenerlos seguros y confidenciales, también después de que termine el servicio.</li>
          <li>No usarlos para fines propios ni entregarlos a otros, salvo a los proveedores de la sección 8.</li>
          <li>Ayudar al comercio a responder las consultas y reclamos de sus clientes.</li>
        </ul>
      </LegalSection>

      <LegalSection id="seguridad" title="10. Seguridad y conservación">
        <p>
          Usamos conexiones cifradas, contraseñas cifradas, permisos por comercio para que nadie vea datos de otro
          negocio, y acceso restringido para nuestro equipo.
        </p>
        <p>
          Guardamos los datos mientras la cuenta del comercio esté activa. Cuando se borra la cuenta, borramos sus datos
          y los de sus clientes, salvo lo que la ley obligue a conservar, como los registros de pagos.
        </p>
      </LegalSection>

      <LegalSection id="cambios" title="11. Cambios a esta política">
        <p>
          Si cambiamos algo importante, como las finalidades o el Responsable, avisaremos por correo a los comercios y
          en esta página antes de aplicarlo.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
