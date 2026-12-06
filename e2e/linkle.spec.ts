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
  for (const name of ['Sohbet ara', 'Yeni sohbet']) expect(Math.abs(await middle(page.getByRole('button', { name, exact: true })) - headingLine)).toBeLessThan(8);
  await expect(page.getByRole('button', { name: 'Arkadaş ekle', exact: true })).toHaveCount(0);
  await page.route('**/api/friends', route => route.fulfill({ json: [{ id: 999, name: 'Deniz Arkadaş', username: 'deniz', relation: 'friends' }] }));
  await page.reload();
  await expect(page.getByRole('button', { name: /Deniz Arkadaş/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sohbet ara', exact: true }).click();
  await page.getByLabel('Sohbet adı', { exact: true }).fill('olmayan');
  await expect(page.getByRole('button', { name: /Deniz Arkadaş/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sohbet ara', exact: true }).click();
  // The plus button offers a chat with a friend, a new group, or adding someone.
  await page.getByRole('button', { name: 'Yeni sohbet', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Yeni sohbet' });
  await expect(sheet.getByRole('button', { name: /Deniz Arkadaş/ })).toBeVisible();
  await sheet.getByRole('button', { name: 'Yeni grup', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Deniz Arkadaş' })).toBeVisible();
  await page.getByRole('button', { name: 'Formu kapat', exact: true }).click();
  await page.getByRole('button', { name: 'Yeni sohbet', exact: true }).click();
  await sheet.getByRole('button', { name: 'Arkadaş ekle', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Kişiler ve mesajlar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.unroute('**/api/friends');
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
  await expect(page.getByRole('button', { name: 'Bunu gösterme', exact: true })).toHaveCount(0);
  const unwanted = (await heading.textContent())!;
  await page.getByRole('button', { name: 'Geç', exact: true }).click();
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
  await page.getByRole('button', { name: 'Beğendiklerimle devam (2)' }).click();
  await expect(page.getByRole('heading', { name: 'Son karar hangisi?' })).toBeVisible();
  await expect(page.getByLabel('Aday zaman', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Arkadaşlarına sor', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: `${second} seç`, exact: true }).click();
  await expect(page.getByRole('heading', { name: second, exact: true })).toBeVisible();
  // Places are shown on a map inside the app; nothing sends the person to Google.
  await expect(page.getByRole('button', { name: /Deneme Mekânı/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('decision-map').locator('.leaflet-interactive')).not.toHaveCount(0);
  await expect(page.locator('a[href*="google."]')).toHaveCount(0);
  await expect(page.getByText('Hazır fikir kataloğu')).toHaveCount(0);
  // Going back to the cards sits at the top and lets the choices be made again.
  for (const name of ['Kararı değiştir', '← Seçimi değiştir']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  const top = async (name: string) => (await page.getByRole('button', { name, exact: true }).boundingBox())!.y;
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const name of ['← Kartlara dön', 'Yeni kartlar']) expect(await top(name)).toBeLessThan(200);
  await page.getByRole('button', { name: '← Kartlara dön', exact: true }).click();
  await expect(heading).toHaveText(unwanted);
  await expect(page.getByRole('button', { name: /Beğendiklerimle devam/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '← Seçimi değiştir', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Beğen', exact: true }).click();
  await page.getByRole('button', { name: 'Beğendiklerimle devam (1)' }).click();
  await page.getByRole('button', { name: `${unwanted} seç`, exact: true }).click();
  await expect(page.getByRole('heading', { name: unwanted, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // New cards do not throw the earlier ones away.
  await page.getByRole('button', { name: 'Yeni kartlar', exact: true }).click();
  await page.getByRole('button', { name: 'Beğendiklerimle devam (1)' }).click();
  await page.getByRole('button', { name: `${unwanted} seç`, exact: true }).click();

  // Once a place is picked the plan can be published, sent, or left alone.
  const group = await page.context().request.post('/api/squads', { data: { name: 'Paylaşım Ekibi', description: '' }, headers: { Origin: new URL(page.url()).origin, 'Idempotency-Key': 'linkle-share-group' } });
  expect(group.ok()).toBe(true);
  await page.getByRole('button', { name: 'Devam et', exact: true }).click();
  const share = page.getByRole('dialog', { name: 'Planı paylaş' });
  await share.getByRole('button', { name: 'Etkinliklere ekle', exact: true }).click();
  await expect(share.getByRole('status')).toHaveText('Etkinliklere eklendi.');
  await share.getByRole('button', { name: 'Akışta paylaş', exact: true }).click();
  await expect(share.getByRole('status')).toHaveText('Akışta arkadaşlarınla paylaşıldı.');
  await share.getByRole('button', { name: 'Oylama linki oluştur', exact: true }).click();
  const vote = share.getByTestId('vote-link');
  await expect(vote).toContainText('/p/');
  const token = (await vote.textContent())!.split('/p/')[1].trim();
  expect((await page.context().request.get(`/api/public/plans/${token}`)).ok()).toBe(true);
  await share.getByRole('button', { name: 'Gruba gönder', exact: true }).click();
  await share.locator('.share-target').first().click();
  await expect(share.getByRole('status')).toContainText('sohbetine gönderildi.');
  await share.getByRole('button', { name: 'Ana ekrana dön', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Yapacak bir şey bulamadım' })).toBeVisible();

  // A feed post sent into a chat looks like an event, with the map inside the app.
  await nav.getByRole('button', { name: 'Akış', exact: true }).click();
  const shared = page.getByTestId('feed-post').filter({ hasText: unwanted }).first();
  await shared.getByRole('button', { name: 'Gruba gönder', exact: true }).click();
  await page.getByRole('dialog', { name: 'Gruba gönder' }).locator('.share-target').first().click();
  await nav.getByRole('button', { name: 'Ana sayfa', exact: true }).click();
  await page.getByText(`Akış · ${unwanted}`).click();
  await expect(page.getByTestId('shared-event')).toHaveCount(2);
  await expect(page.getByText('Akıştan bir çağrı')).toHaveCount(0);
  await page.getByRole('button', { name: 'Haritada gör', exact: true }).last().click();
  await expect(page.getByTestId('decision-map')).toBeVisible();
  await expect(page.locator('a[href*="google."]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gruplara dön', exact: true }).click();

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
  await page.getByRole('button', { name: 'Kesinleştir', exact: true }).first().click();
  await expect(page.getByText('Kesinleşti', { exact: false }).first()).toBeVisible();

  await friend.reload();
  await expect(friend.getByRole('heading', { name: 'Plan kesinleşti' })).toBeVisible();
  await expect(friend.getByRole('heading', { name: title })).toBeVisible();
  await expect(friend.getByRole('button', { name: 'Takvime ekle' })).toBeVisible();
  await context.close();

  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click();
  // Location is picked from suggestions instead of being typed out in full.
  const location = page.getByLabel('Konumun (semt veya şehir)', { exact: true });
  await location.fill('kadik');
  await page.getByRole('button', { name: 'Kadıköy, İstanbul', exact: true }).click();
  await expect(location).toHaveValue('Kadıköy, İstanbul');
  await page.getByRole('button', { name: 'Beşiktaş', exact: true }).click();
  await expect(location).toHaveValue('Beşiktaş, İstanbul');
  await expect(page.getByRole('button', { name: 'Beşiktaş', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const learning = page.getByLabel('Seçimlerim önerileri geliştirsin', { exact: true });
  await expect(learning).toBeChecked();
  await learning.click();
  await expect(learning).not.toBeChecked();
  await page.getByRole('button', { name: 'Ayarları kapat', exact: true }).click();

  await nav.getByRole('button', { name: 'Akış', exact: true }).click();
  const square = async (locator: ReturnType<typeof page.getByRole>) => { const box = (await locator.boundingBox())!; expect(Math.abs(box.width - box.height)).toBeLessThan(1); };

  // The kind of call is picked from a visible row, without emoji or a hidden section.
  await page.getByRole('button', { name: 'Çağrı Aç', exact: true }).click();
  const composer = page.getByRole('dialog', { name: 'Yeni buluşma çağrısı' });
  await expect(composer.getByRole('button', { name: 'Yemek & Pizza', exact: true })).toBeVisible();
  await expect(composer.getByText('Bir ruh hali ekle')).toHaveCount(0);
  expect(await composer.innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
  await composer.getByRole('button', { name: 'Pencereyi kapat', exact: true }).click();

  const origin = { Origin: new URL(page.url()).origin };
  expect((await page.context().request.post('/api/social', { data: { activity: 'Sahilde yürüyüş', tag: 'Spor & Outdoor', location: 'Moda', timeframe: 'Yarın', lookingFor: '2 kişi' }, headers: origin })).ok()).toBeTruthy();
  expect((await page.context().request.post('/api/community-events', { data: { title: 'Kart denemesi', description: 'Deneme', startAt: Date.now() + 30 * 86400000, location: 'Moda', price: 'Ücretsiz', category: 'Konser', point: null }, headers: origin })).ok()).toBeTruthy();
  await page.reload();
  await nav.getByRole('button', { name: 'Akış', exact: true }).click();
  const post = page.getByTestId('feed-post').filter({ hasText: 'Sahilde yürüyüş' });
  for (const name of ['Kişiye gönder', 'Gruba gönder']) await square(post.getByRole('button', { name, exact: true }));

  await nav.getByRole('button', { name: 'Etkinlikler', exact: true }).click();
  const event = page.locator('article').filter({ hasText: 'Kart denemesi' });
  await expect(event.getByTestId('event-date')).toBeVisible();
  await square(event.getByRole('button', { name: 'Gruba gönder', exact: true }));
  expect((await event.getByRole('button', { name: 'Katılacağım', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(40);

  await nav.getByRole('button', { name: 'Anılar', exact: true }).click();
  await expect(page.getByText('İyi ki çekmişiz', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'İlk albümünü oluştur', exact: true }).click();
  await page.getByLabel('Anı başlığı', { exact: true }).fill('Moda akşamı');
  await page.getByLabel('Grup adı', { exact: true }).fill('Biz');
  await page.getByLabel('Buluşma yeri', { exact: true }).fill('Moda');
  await page.getByLabel('Buluşma tarihi', { exact: true }).fill('2026-10-20');
  expect((await page.getByRole('button', { name: 'Albümü oluştur', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Albümü oluştur', exact: true }).click();
  await expect(page.locator('.memory-tile').filter({ hasText: 'Moda akşamı' })).toBeVisible();
});
