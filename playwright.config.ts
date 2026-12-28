import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000';
// En CI las apps ya vienen compiladas (`next start`): `next dev` compila cada página en la primera visita
// y puede pasarse del tiempo de la prueba.
const server = process.env.PLAYWRIGHT_SERVER === 'start' ? 'start' : 'dev';

// `next dev` bloquea el HMR y los recursos de desarrollo si el host no está permitido, y la página
// no se hidrata. Se suma 127.0.0.1 a lo que ya traiga la variable (p. ej. la IP de la red local).
const devServerEnv = {
  DEV_ALLOWED_ORIGINS: [process.env.DEV_ALLOWED_ORIGINS, '127.0.0.1'].filter(Boolean).join(','),
};

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : [
        {
          command: `pnpm --filter @sellio/web ${server}`,
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
          env: devServerEnv,
        },
        {
          command: `pnpm --filter @sellio/cards ${server}`,
          url: process.env.PLAYWRIGHT_CARDS_URL ?? 'http://127.0.0.1:3001',
          reuseExistingServer: true,
          timeout: 120_000,
          env: devServerEnv,
        },
      ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
