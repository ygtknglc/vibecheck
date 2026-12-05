import { test, expect } from '@playwright/test';

test('@linkle organizer shares a link, a friend votes without an account, the plan is confirmed', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Yeni hesap oluştur', exact: true }).click();
  await page.getByLabel('Adın', { exact: true }).fill('Düzenleyen');
  await page.getByLabel('E-posta', { exact: true }).fill(`linkle-${Date.now()}@example.test`);
  await page.getByLabel('Şifre', { exact: true }).fill('e2e-only-password-2026');
  await page.getByRole('button', { name: 'Hesap oluştur', exact: true }).click();

  const nav = page.getByRole('navigation', { name: 'Ana gezinme' });
  for (const name of ['Gruplar', 'Akış', 'Etkinlikler', 'Anılar', 'Profil']) await expect(nav.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Yapacak bir şey bulamadım' }).click();
  await expect(page.getByRole('heading', { name: 'Kimler geliyor?' })).toBeVisible();
  await page.getByRole('button', { name: /^Lovers/ }).click();
  await expect(page.getByRole('heading', { name: 'Nasıl bir ortam istersin?' })).toBeVisible();
  await page.getByRole('button', { name: /^Sürpriz yap/ }).click();
  await expect(page.getByRole('heading', { name: 'Bütçen nasıl?' })).toBeVisible();
  await page.getByRole('button', { name: /^Fark etmez/ }).click();
  await expect(nav).toBeVisible();
  await expect(page.getByTestId('idea-card')).toHaveCount(4);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByText('Yapay zekâ', { exact: false })).toHaveCount(0);
  const unwanted = (await page.getByTestId('idea-card').last().getByRole('heading').textContent())!;
  await page.getByTestId('idea-card').last().getByRole('button', { name: 'Bunu gösterme', exact: true }).click();
  await expect(page.getByRole('heading', { name: unwanted, exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Başka öneriler', exact: true }).click();
  await expect(page.getByTestId('idea-card')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: unwanted, exact: true })).toHaveCount(0);
  const first = page.getByTestId('idea-card').first();
  await expect(first.getByTestId('idea-reason')).not.toBeEmpty();
  // Sharing with groups happens from the group or the feed, never from a suggestion card.
  await expect(page.getByRole('button', { name: 'Çağrı aç', exact: true })).toHaveCount(0);
  const title = (await first.getByRole('heading').textContent())!;
  await first.getByRole('button', { name: 'Seç', exact: true }).click();
  const tomorrow = new Date(Date.now() + 86400000);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(tomorrow);
  await page.getByLabel('Aday zaman', { exact: true }).fill(`${day}T19:00`);
  await page.getByRole('button', { name: 'Zaman ekle', exact: true }).click();
  await page.getByRole('button', { name: 'Link oluştur', exact: true }).click();
  const link = await page.getByLabel('Plan linki', { exact: true }).inputValue();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, timezoneId: 'Europe/Istanbul' });
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.getByRole('heading', { name: 'Düzenleyen bir plan öneriyor' })).toBeVisible();
  await expect(friend.getByLabel('Şifre')).toHaveCount(0);
  for (const box of await friend.getByRole('checkbox').all()) await box.check();
  await friend.getByLabel('Adın', { exact: true }).fill('Ece');
  await friend.getByRole('button', { name: 'Gönder', exact: true }).click();
  await expect(friend.getByText('Cevabın kaydedildi.')).toBeVisible();

  await page.getByRole('button', { name: 'Cevapları gör', exact: true }).click();
  await expect(page.getByText('Ece').first()).toBeVisible();
  await page.getByRole('button', { name: 'Kesinleştir', exact: true }).click();
  await expect(page.getByText('Kesinleşti', { exact: false }).first()).toBeVisible();

  await friend.reload();
  await expect(friend.getByRole('heading', { name: 'Plan kesinleşti' })).toBeVisible();
  await expect(friend.getByRole('heading', { name: title })).toBeVisible();
  await expect(friend.getByRole('button', { name: 'Takvime ekle' })).toBeVisible();
  await context.close();

  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click();
  const learning = page.getByLabel('Seçimlerim önerileri geliştirsin', { exact: true });
  await expect(learning).toBeChecked();
  await learning.click();
  await expect(learning).not.toBeChecked();
  await page.getByRole('button', { name: 'Ayarları kapat', exact: true }).click();

  await nav.getByRole('button', { name: 'Akış', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Çağrı Aç', exact: true })).toBeVisible();
});
