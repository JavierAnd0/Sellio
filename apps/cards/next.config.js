/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Solo en desarrollo: otros hosts que pueden pedir los recursos de `next dev` (p. ej. la IP del Mac
  // para probar desde el iPhone). Sin esto Next bloquea esos recursos y la página no se hidrata.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  transpilePackages: ['@sellio/ui', '@sellio/domain', '@sellio/db', '@sellio/wallet-render'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
