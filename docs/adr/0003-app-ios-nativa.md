# ADR-0003 — App nativa de iPhone para el comercio

**Estado:** Aceptado
**Fecha:** 2026-12-03
**Autor:** Fundador de Sellio

## Contexto

Los comercios piden revisar su negocio y gestionar tarjetas desde el celular. Hasta ahora la app nativa estaba fuera de alcance en V1. Hay que decidir plataforma, cómo se cobra dentro de la app, cómo se mantiene la fidelidad de marca y cómo habla la app con el servidor.

Fuerzas en juego: Apple exige su sistema de compras dentro de la app para contenido digital (guideline 3.1.1); la identidad visual de Sellio es prioridad número 1; el equipo es pequeño y no puede sostener dos apps nativas a la vez.

## Decisión

- **Solo iPhone, en SwiftUI** (iOS 18 o superior). Android queda fuera por ahora. Aceptamos conscientemente que cerca del 80% del mercado colombiano usa Android: la web sigue siendo el canal completo para esos comercios.
- **El cobro dentro de la app se hace con StoreKit 2**, por la guideline 3.1.1 de Apple. Wompi sigue siendo el cobro en la web.
- **Un solo `organizations.plan`**, alimentado por los dos proveedores (Wompi y Apple). Un comercio paga por un solo proveedor a la vez; no se permite pagar dos veces.
- **La vista previa de la tarjeta se pinta con `WKWebView`** para mantener la fidelidad de marca con el renderer web, en vez de reimplementarlo en SwiftUI.
- **La API es `/api/mobile/v1`**, JSON, autenticada con el bearer token de Supabase. Errores con forma `{ error: { code, message } }` y mensajes en español.

## Alternativas consideradas

- **Multiplataforma (React Native / Flutter):** cubriría Android, pero duplica el trabajo del renderer y se aleja de la sensación nativa que buscamos en iPhone.
- **PWA:** sin StoreKit ni presencia en la App Store; no resuelve la necesidad de cobrar y descubrir la app.
- **Cobrar con Wompi dentro de la app:** Apple lo rechazaría (3.1.1).
- **Reimplementar el renderer de tarjetas en SwiftUI:** riesgo alto de divergencia visual con la web.
- **Reusar Server Actions desde la app:** están atadas a cookies y a Next.js; una API explícita es más estable para un cliente nativo.

## Consecuencias

- Positivas: experiencia nativa para el dueño; cobro aceptado por Apple; una sola fuente de verdad del plan; la marca se ve igual en web y app.
- Negativas: Android sin app por ahora; Apple retiene su comisión en las compras dentro de la app; hay que mantener una API versionada y dos proveedores de cobro.
- Seguimiento: demanda de Android entre los comercios; fricción por tener dos proveedores de cobro; versionado de `/api/mobile/v1` cuando la app tenga usuarios en versiones viejas.
