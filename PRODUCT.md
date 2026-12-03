# Producto

## Plataforma

web

## Usuarios

**Principal: el comercio.** Dueño o administrador de un restaurante o cafetería en Colombia (28–45 años), con 50–500 clientes recurrentes al mes. Usa Instagram Business, pero no tiene un programa de lealtad digital. Usa el dashboard (`apps/web`, app.sellio.co) **sobre todo desde el celular, dentro del local**: entre un cliente y otro, con prisa y de pie en la caja. Su trabajo ahí es dar y canjear puntos, ver quién vuelve y avisar de promociones.

**Secundario: el cliente del comercio.** Abre su tarjeta pública (`apps/cards`, s.sellio.co) desde el celular, se registra con el QR del local, acumula puntos y guarda la tarjeta en Apple Wallet o Google Wallet. No tiene cuenta en Sellio y no instala nada.

**Interno: el fundador.** Consulta los KPIs del negocio en `/admin/metrics`.

## Para qué existe

Sellio permite a un comercio pequeño montar su propio programa de puntos digital, sin código, sin plástico y sin una app que el cliente tenga que instalar. El comercio diseña la tarjeta con su marca. El cliente la recibe por QR o por link, y la tarjeta vive en su teléfono. Cada visita suma puntos que luego se canjean por recompensas que define el comercio. El éxito es que los clientes vuelvan más, y que el comercio lo vea y pueda actuar: con métricas, cohortes y campañas que llegan como notificación al Wallet.

## Posicionamiento

- **El cliente no instala nada.** La tarjeta vive en Apple Wallet o Google Wallet, o se abre con un link o un QR.
- **Pensado para Colombia.** Cobro en pesos (COP) con Wompi (PSE, Nequi, tarjetas) y precios para negocio pequeño.
- **La tarjeta lleva la marca del comercio.** El card builder visual tiene gradientes, efectos, modo libre y reverso; la tarjeta es del comercio, no de Sellio.
- **Listo en minutos.** La configuración toma menos de 10 minutos, sin conocimientos técnicos. Meta de onboarding: menos de 1 h sin ayuda del fundador.

## Contexto de uso

- El comercio atiende mientras usa Sellio: sesiones cortas en el celular, a menudo con una sola mano y con el cliente esperando en la caja. Lo más frecuente (sumar o canjear puntos, buscar un cliente) tiene que salir rápido y sin errores.
- Configurar (crear tarjetas, preparar campañas, leer analytics) también pasa en el celular, a veces en computador fuera de turno.
- El cliente llega por un QR impreso en el local (hay una página de póster con el QR), hace check-in en `/check-in/[orgSlug]` y guarda la tarjeta en su Wallet.
- Las campañas llegan como notificación en la pantalla de bloqueo, desde el pase de Wallet del comercio.
- Mercado inicial: Bogotá, Medellín y Cali. Todo en español de Colombia (formato `es-CO`).

## Capacidades y límites

- **Comercio:**
  - Onboarding, tarjetas (CRUD y card builder), sistema de puntos (sumar y canjear).
  - Clientes: importación masiva por CSV.
  - Recompensas, analytics con cohortes, invitaciones de equipo, póster con QR y tour guiado del dashboard.
  - Encuesta NPS.
  - Campañas a Wallet (planes Elite y Enterprise).
- **Cliente:** check-in público con consentimiento de privacidad y límite de intentos. Tarjeta pública. Pases de Apple Wallet (con actualización por push) y de Google Wallet.
- **Planes:** Basic ($35.000 COP/mes), Elite ($95.000 COP/mes) y Enterprise. El número de tarjetas que se pueden crear depende del plan.
- **Stack:** Next.js (App Router) + Tailwind, Supabase (Postgres, Auth, RLS), Wompi, Resend, Sentry. Monorepo con Turborepo y pnpm.
- **App de iPhone para el comercio:** app nativa (solo iPhone) para que el dueño o administrador vea su negocio, gestione tarjetas y cobre su plan con la App Store. La caja sigue en la web. Ver ADR-0003.
- **Fuera de alcance en V1:** app para Android, multi-sucursal complejo, marketplace para que el cliente descubra negocios y CRM completo.
- **Terminología:** "comercio" (el negocio), "cliente" (quien acumula puntos), "tarjeta" (el programa de puntos), "campaña" (mensaje que llega al Wallet), "teléfonos" (la unidad de alcance de una campaña: dispositivos con la tarjeta en su Wallet).

## Compromisos de marca

- **La identidad visual actual de Sellio es la prioridad número 1** y no se pierde en ningún cambio de frontend. La define el código existente y se documenta aparte (ver DESIGN.md cuando exista).
- **La tarjeta del cliente lleva la marca del comercio.** Sellio queda en segundo plano en todo lo que ve el cliente final.
- **Voz:** español colombiano, cercano y directo, de tú. Sin jerga técnica frente al comercio.

## Pruebas disponibles

- Validación de M1 y criterios de los milestones en `PLAN.md`. Decisiones técnicas en `docs/adr/`.
- Hoy no hay testimonios, logos de clientes, casos de estudio ni métricas públicas. No se inventan.
- El logo del pase de Wallet es todavía un PNG provisional de 1×1.
- Prototipos HTML antiguos en `apps/web/public/` (`mockup-landing.html`, `sellio-template.html`).

## Principios del producto

1. **Lo de la caja va primero.** Lo que el comercio hace con el cliente delante tiene que salir rápido en el celular, con una mano.
2. **Cero fricción para el cliente final.** Nada de apps, cuentas ni pasos que no sean imprescindibles; si exige instalar algo, no va.
3. **La marca del comercio por delante.** Sellio sirve para que el negocio luzca suyo, no para lucirse.
4. **Números honestos.** Alcance, métricas y resultados se muestran tal como son, aunque sean cero o el envío haya fallado.
5. **Sin código, sin manual.** Si el comercio necesita ayuda del fundador para hacerlo, el diseño falló.

## Accesibilidad e inclusión

- Contraste de texto AA (4.5:1) como mínimo; el token `--muted` se subió para cumplirlo.
- Áreas táctiles de al menos 44 px en el celular. Inputs de 16 px en móvil para evitar el zoom de iOS.
- Se usa en exteriores y con luz variable dentro del local: no depender de un contraste fino ni solo del color.
