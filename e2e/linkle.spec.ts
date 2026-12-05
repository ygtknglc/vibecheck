import { test, expect } from '@playwright/test';

test('@linkle organizer shares a link, a friend votes without an account, the plan is confirmed', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Yeni hesap oluştur', exact: true }).click();
  await page.getByLabel('Adın', { exact: true }).fill('Düzenleyen');
  await page.getByLabel('E-posta', { exact: true }).fill(`linkle-${Date.now()}@example.test`);
  await page.getByLabel('Şifre', { exact: true }).fill('e2e-only-password-2026');
  await page.getByRole('button', { name: 'Hesap oluştur', exact: true }).click();

  const nav = page.getByRole('navigation', { name: 'Ana gezinme' });
  for (const name of ['Ana sayfa', 'Akış', 'Etkinlikler', 'Anılar', 'Profil']) await expect(nav.getByRole('button', { name, exact: true })).toBeVisible();
  expect((await page.locator('.app-header').boundingBox())!.height).toBeLessThanOrEqual(46);
  await nav.getByRole('button', { name: 'Anılar', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Anı/ }).first()).toBeVisible();
  await expect(page.getByText('Fotoğraf bekleyen', { exact: false })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Akış', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Akış', exact: true })).toBeVisible();
  await expect(page.getByText('Nereye, ne zaman gideceğini paylaş', { exact: false })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Ana sayfa', exact: true }).click();
  // The first screen is a home: the big bored button, then chats with groups or friends.
  await expect(page.getByRole('heading', { name: 'Gruplarım' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Yeni grup' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sohbetler', exact: true })).toBeVisible();
  // Groups and friends share one list; search and add sit beside the heading.
  await expect(page.getByRole('tab')).toHaveCount(0);
  const middle = async (locator: ReturnType<typeof page.getByRole>) => { const box = (await locator.boundingBox())!; return box.y + box.height / 2; };
  const headingLine = await middle(page.getByRole('heading', { name: 'Sohbetler', exact: true }));
  for (const name of ['Sohbet ara', 'Yeni grup']) expect(Math.abs(await middle(page.getByRole('button', { name, exact: true })) - headingLine)).toBeLessThan(8);
  await page.route('**/api/friends', route => route.fulfill({ json: [{ id: 999, name: 'Deniz Arkadaş', username: 'deniz', relation: 'friends' }] }));
  await page.reload();
  await expect(page.getByRole('button', { name: /Deniz Arkadaş/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sohbet ara', exact: true }).click();
  await page.getByLabel('Sohbet adı', { exact: true }).fill('olmayan');
  await expect(page.getByRole('button', { name: /Deniz Arkadaş/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sohbet ara', exact: true }).click();
  await page.unroute('**/api/friends');
  await page.getByRole('button', { name: 'Arkadaş ekle', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Kişiler ve mesajlar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await nav.getByRole('button', { name: 'Etkinlikler', exact: true }).click();
  for (const name of ['Aramayı aç veya kapat', 'Etkinlik zamanı filtresi', 'Etkinlik ekle']) {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);
  }
  await nav.getByRole('button', { name: 'Ana sayfa', exact: true }).click();
  const bored = page.getByRole('button', { name: 'Yapacak bir şey bulamadım' });
  const height = (await bored.boundingBox())!.height;
  expect(height).toBeGreaterThan(90); expect(height).toBeLessThan(140);
  await page.route('**/api/ai/idea-places*', route => route.fulfill({ json: { places: [{ name: 'Deneme Mekânı', address: 'Moda Caddesi', lat: 40.98, lon: 29.02 }] } }));
  await bored.click();
  await expect(page.getByRole('heading', { name: 'Kimler geliyor?' })).toBeVisible();
  await page.getByRole('button', { name: /^Lovers/ }).click();
  await expect(page.getByRole('heading', { name: 'Nasıl bir ortam istersin?' })).toBeVisible();
  await page.getByRole('button', { name: /^Sürpriz yap/ }).click();
  await expect(page.getByRole('heading', { name: 'Bütçen nasıl?' })).toBeVisible();
  await page.getByRole('button', { name: /^Fark etmez/ }).click();
  await expect(nav).toBeVisible();
  // One photo card at a time; the user answers by tapping.
  const card = page.getByTestId('idea-card');
  await expect(card).toHaveCount(1);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByText('Yapay zekâ', { exact: false })).toHaveCount(0);
  await expect.poll(() => card.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  // Like and skip are reachable on a short phone without scrolling past the bottom bar.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 361, height: 721 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => { const like = (await page.getByRole('button', { name: 'Beğen', exact: true }).boundingBox())!, bar = (await nav.boundingBox())!; return like.y + like.height - bar.y; }).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
  // Sharing with groups happens from the group or the feed, never from a suggestion card.
  await expect(page.getByRole('button', { name: 'Çağrı aç', exact: true })).toHaveCount(0);
  for (const name of ['Planlarım', 'Konumu değiştir']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(page.getByText('Konum:', { exact: false })).toHaveCount(0);
  const heading = card.getByRole('heading');
  const unwanted = (await heading.textContent())!;
  await page.getByRole('button', { name: 'Bunu gösterme', exact: true }).click();
  await expect(heading).not.toHaveText(unwanted);
  const swipe = async (distance: number) => {
    const box = (await card.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 3;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + distance, y, { steps: 8 }); await page.mouse.up();
  };
  // Swipe left skips, swipe right likes.
  const skipped = (await heading.textContent())!;
  await swipe(-220);
  await expect(heading).not.toHaveText(skipped);
  await expect(card.getByTestId('idea-reason')).not.toBeEmpty();
  const first = (await heading.textContent())!;
  await swipe(220);
  await expect(heading).not.toHaveText(first);
  const second = (await heading.textContent())!;
  await page.getByRole('button', { name: 'Beğen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Son karar hangisi?' })).toBeVisible();
  await expect(page.getByLabel('Aday zaman', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Arkadaşlarına sor', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: `${second} seç`, exact: true }).click();
  await expect(page.getByRole('heading', { name: second, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Deneme Mekânı/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Haritada ara', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Plans shared by link keep working for friends without an account.
  const idea = { title: second, why: 'Deneme', duration: '1 saat', budget: '$', area: 'İstanbul', mapsQuery: 'deneme' };
  const made = await (await page.context().request.post('/api/link-plans', { data: { prompt: 'Plan', activities: [idea], times: [Date.now() + 86400000] }, headers: { Origin: new URL(page.url()).origin } })).json();
  const link = `${new URL(page.url()).origin}/p/${made.token}`;
  const title = second;

  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, timezoneId: 'Europe/Istanbul' });
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.getByRole('heading', { name: 'Düzenleyen bir plan öneriyor' })).toBeVisible();
  await expect(friend.getByLabel('Şifre')).toHaveCount(0);
  for (const box of await friend.getByRole('checkbox').all()) await box.check();
  await friend.getByLabel('Adın', { exact: true }).fill('Ece');
  await friend.getByRole('button', { name: 'Gönder', exact: true }).click();
  await expect(friend.getByText('Cevabın kaydedildi.')).toBeVisible();

  await nav.getByRole('button', { name: 'Ana sayfa', exact: true }).click();
  await page.getByRole('button', { name: 'Yapacak bir şey bulamadım' }).click();
  await page.getByRole('button', { name: 'Planlarım', exact: true }).click();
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
