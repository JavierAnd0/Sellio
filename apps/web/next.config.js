// @ts-check
const { withSentryConfig } = require('@sentry/nextjs');
const createNextIntlPlugin = require('next-intl/plugin');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // El indicador de `next dev` tapaba la tarjeta en /embed/* (la vista previa del builder de iOS).
  // Solo afecta a desarrollo; los errores de compilación se siguen mostrando.
  devIndicators: false,
  // Solo en desarrollo: otros hosts que pueden pedir los recursos de `next dev` (p. ej. la IP del Mac
  // para probar desde el iPhone). Sin esto Next bloquea esos recursos y la página no se hidrata.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  transpilePackages: [
    '@sellio/ui',
    '@sellio/domain',
    '@sellio/db',
    '@sellio/emails',
    '@sellio/payments',
    '@sellio/wallet-render',
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
    // unauthorized() / forbidden(): /embed/qr-poster responde 401/403 de verdad (la app lo distingue).
    authInterrupts: true,
  },
  async headers() {
    return [
      {
        // Exclude Next.js internals (_next/*, __nextjs*) so the dev overlay works correctly
        source: '/((?!_next|__nextjs).*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

module.exports = withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  hideSourceMaps: true,
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
    automaticVercelMonitors: true,
  },
});
