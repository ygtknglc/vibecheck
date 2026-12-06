import { test, expect } from '@playwright/test';

// A phone: touch input, narrow screen. Nothing may stick out sideways and every panel must sit inside the screen.
test.use({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

test('every main screen and panel fits a phone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Yeni hesap oluştur', exact: true }).click();
  await page.getByLabel('Adın', { exact: true }).fill('Telefon');
  await page.getByLabel('E-posta', { exact: true }).fill(`phone-${Date.now()}@example.test`);
  await page.getByLabel('Şifre', { exact: true }).fill('e2e-only-password-2026');
  await page.getByRole('button', { name: 'Hesap oluştur', exact: true }).click();
  const fits = async (what: string) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide, `${what} sticks out by ${wide}px`).toBeLessThanOrEqual(1);
  };
  const inside = async (locator: ReturnType<typeof page.locator>, what: string) => {
    const box = (await locator.boundingBox())!;
    expect(box.x, `${what} left`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${what} right`).toBeLessThanOrEqual(375);
  };
  for (const name of ['Ana sayfa', 'Akış', 'Etkinlikler', 'Anılar', 'Profil']) {
    await page.getByRole('button', { name, exact: true }).first().tap();
    await expect(page.locator('main')).toBeVisible();
    await fits(name);
  }
  await page.getByRole('button', { name: 'Ana sayfa', exact: true }).first().tap();
  await page.locator('header button').first().tap();
  await inside(page.getByLabel('Bildirimler', { exact: true }).last(), 'notifications');
  await page.getByRole('button', { name: 'Bildirimleri kapat' }).tap();
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).first().tap();
  const settings = page.getByRole('dialog', { name: 'Ayarlar', exact: true });
  await inside(settings, 'settings');
  await expect(settings.getByRole('button', { name: 'Konumumu kullan' })).toBeVisible();
  await fits('settings');
  await settings.getByRole('button', { name: 'Ayarları kapat' }).tap();
  await page.getByRole('button', { name: 'Yapacak bir şey bulamadım' }).tap();
  await page.getByRole('button', { name: /^Solo/ }).tap();
  await page.getByRole('button', { name: /^Açık hava/ }).tap();
  await page.locator('main button').filter({ hasText: 'Rahat' }).tap();
  await expect(page.getByText('Sana göre öneriler')).toBeVisible();
  await fits('deck');
});
