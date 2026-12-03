import { expect, test } from '@playwright/test';

type Payload = { design: Record<string, unknown>; primaryColor: string; side: 'front' | 'back' };

async function setPreview(page: import('@playwright/test').Page, payload: Payload) {
  await page.waitForFunction(() => typeof (window as unknown as { sellioSetPreview?: unknown }).sellioSetPreview === 'function');
  await page.evaluate((p) => (window as unknown as { sellioSetPreview: (x: unknown) => void }).sellioSetPreview(p), payload);
}

test('renders the card after sellioSetPreview', async ({ page }) => {
  await page.goto('/embed/card-preview');
  await setPreview(page, { design: { template: 'classic', cardName: 'Café Prueba' }, primaryColor: '#E8341A', side: 'front' });
  await expect(page.getByText('Café Prueba')).toBeVisible();
});

test('notifies the native app when ready', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __msgs: string[]; webkit: unknown };
    w.__msgs = [];
    w.webkit = { messageHandlers: { sellioPreview: { postMessage: (m: string) => w.__msgs.push(m) } } };
  });
  await page.goto('/embed/card-preview');
  await setPreview(page, { design: { template: 'classic', cardName: 'Listo' }, primaryColor: '#E8341A', side: 'front' });
  await expect(page.getByText('Listo')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __msgs: string[] }).__msgs)).toContain('ready');
});

test('announces it is mounted before receiving a payload', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __msgs: string[]; webkit: unknown };
    w.__msgs = [];
    w.webkit = { messageHandlers: { sellioPreview: { postMessage: (m: string) => w.__msgs.push(m) } } };
  });
  await page.goto('/embed/card-preview');
  await page.waitForFunction(() => typeof (window as unknown as { sellioSetPreview?: unknown }).sellioSetPreview === 'function');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __msgs: string[] }).__msgs)).toEqual(['mounted']);
});

test('shows the back face and has no scrollbars', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto('/embed/card-preview');
  await setPreview(page, { design: { template: 'classic', cardType: 'stamps', businessName: 'Café Prueba' }, primaryColor: '#E8341A', side: 'back' });
  await expect(page.getByText('Stamp Card')).toBeVisible();
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth > window.innerWidth,
    y: document.documentElement.scrollHeight > window.innerHeight,
  }));
  expect(overflow).toEqual({ x: false, y: false });
});
