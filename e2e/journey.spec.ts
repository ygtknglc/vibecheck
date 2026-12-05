import { test,expect,type Page } from '@playwright/test';
async function register(page:Page,name:string,email:string){
  await page.getByRole('button',{name:'Yeni hesap oluştur',exact:true}).click();
  await page.getByLabel('Adın',{exact:true}).fill(name);await page.getByLabel('E-posta',{exact:true}).fill(email);await page.getByLabel('Şifre',{exact:true}).fill('e2e-only-password-2026');
  await page.getByRole('button',{name:'Hesap oluştur',exact:true}).click();
  await expect(page.locator('.app-header')).toBeVisible();
}
test('mobile form drafts survive navigation and reload; modal focus returns after Escape',async({page})=>{
  await page.goto('/');await register(page,'Taslak Testi',`draft-${Date.now()}@example.test`);
  await page.getByRole('button',{name:'Yeni grup',exact:true}).click();
  await page.getByLabel('Grup adı',{exact:true}).fill('Kaybolmayan taslak');await page.getByLabel('Açıklama',{exact:true}).fill('Yenilemeden sonra da burada');
  await page.getByRole('button',{name:'Ayarlar',exact:true}).click();await page.getByLabel('Konumun (semt veya şehir)',{exact:true}).fill('Ankara');await page.getByRole('button',{name:'Ayarları kapat',exact:true}).click();
  await page.getByRole('button',{name:'Ana sayfa',exact:true}).click();await expect(page.getByLabel('Grup adı',{exact:true})).toHaveValue('Kaybolmayan taslak');
  await page.reload();await expect(page.getByLabel('Grup adı',{exact:true})).toHaveValue('Kaybolmayan taslak');
  await page.getByRole('button',{name:'Akış',exact:true}).click();const create=page.getByRole('button',{name:'Çağrı Aç',exact:true});await create.click();
  const dialog=page.getByRole('dialog',{name:'Yeni buluşma çağrısı'});await expect(dialog).toBeVisible();await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(create).toBeFocused();
});

test('event search is compact and the removed legacy entry stays absent',async({page},testInfo)=>{
 await page.goto('/');await register(page,'Arama Testi',`search-compact-${Date.now()}@example.test`);await page.getByRole('button',{name:'Etkinlikler',exact:true}).click();
 await expect(page.getByLabel('Etkinlik ara',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Eski kişisel kayıtlar ve yerler',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Aramayı aç veya kapat',exact:true}).click();await page.getByLabel('Etkinlik ara',{exact:true}).fill('Yok');await expect(page.getByLabel('Etkinlik ara',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Aramayı aç veya kapat',exact:true}).click();await expect(page.getByLabel('Etkinlik ara',{exact:true})).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath('compact-events.png'),fullPage:true});
});

test('an event selected on the map reaches the group chat with its map link',async({page})=>{
  await page.goto('/');await register(page,'Harita Testi',`map-event-${Date.now()}@example.test`);
  await page.getByRole('button',{name:'Yeni grup',exact:true}).click();await page.getByLabel('Grup adı',{exact:true}).fill('Haritalı grup');await page.getByRole('button',{name:'Grup oluştur',exact:true}).click();
  await page.getByRole('button',{name:'Etkinlikler',exact:true}).click();await expect(page.getByLabel('Etkinlik adı',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Etkinlik ekle',exact:true}).click();await page.getByLabel('Etkinlik adı',{exact:true}).fill('Parkta buluşalım');await page.getByLabel('Etkinlik tarihi',{exact:true}).fill('2026-11-20');await page.getByLabel('Etkinlik saati',{exact:true}).fill('18:00');await page.getByLabel('Etkinlik yeri',{exact:true}).fill('Seçtiğimiz park');
  await page.getByRole('button',{name:'Haritadan yer seç',exact:true}).click();await expect(page.getByTestId('place-map').locator('.leaflet-tile-pane')).toBeAttached();await page.getByTestId('place-map').click({position:{x:130,y:140}});await expect(page.getByLabel('Seçilen yerin adı',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Etkinliği yayımla',exact:true}).click();await expect(page.getByRole('heading',{name:'Parkta buluşalım',exact:true})).toBeVisible();await page.locator('article').filter({hasText:'Parkta buluşalım'}).getByRole('button',{name:'Gruba gönder',exact:true}).click();await page.getByRole('button',{name:'Haritalı grup →',exact:true}).click();await page.getByRole('button',{name:'Ana sayfa',exact:true}).click();await page.locator('.group-row').filter({hasText:'Haritalı grup'}).click();
  await expect(page.getByLabel('Mesaj',{exact:true})).toBeVisible();await expect(page.getByText(/Parkta buluşalım —/)).toBeVisible();await expect(page.getByRole('link',{name:'Buluşma yerini haritada aç ↗',exact:true})).toHaveAttribute('href',/google.com\/maps\/search\/\?api=1&query=/);
});

test('place search shows a selectable name and address preview before sharing',async({page})=>{
  await page.route('**/api/maps/search',async route=>{expect(route.request().postDataJSON()).toEqual({query:'Kadıköy park'});await route.fulfill({json:[{lat:40.99,lng:29.02,name:'Test Parkı',address:'Kadıköy, İstanbul'}]});});
  await page.goto('/');await register(page,'Yer Arama Testi',`search-${Date.now()}@example.test`);
  await page.getByRole('button',{name:'Etkinlikler',exact:true}).click();await page.getByRole('button',{name:'Etkinlik ekle',exact:true}).click();
  await page.getByRole('button',{name:'Haritadan yer seç',exact:true}).click();await page.getByLabel('Haritada yer ara',{exact:true}).fill('Kadıköy park');await page.getByRole('button',{name:'Ara',exact:true}).click();await page.getByRole('button',{name:'Test Parkı Kadıköy, İstanbul',exact:true}).click();
  await expect(page.getByLabel('Seçilen yerin adı',{exact:true})).toHaveValue('Test Parkı');await expect(page.getByText('Kadıköy, İstanbul',{exact:true})).toBeVisible();
  await page.getByLabel('Seçilen yerin adı',{exact:true}).fill('Parkın ana girişi');await expect(page.getByLabel('Seçilen yerin adı',{exact:true})).toHaveValue('Parkın ana girişi');
});

test('group list shows unread messages and opening the conversation acknowledges them',async({browser})=>{
  const a=await browser.newContext({baseURL:'http://127.0.0.1:3177',viewport:{width:393,height:852}}),b=await browser.newContext({baseURL:'http://127.0.0.1:3177',viewport:{width:393,height:852}});
  try{
    const pa=await a.newPage(),pb=await b.newPage();await pa.goto('/');await register(pa,'Okur A',`read-a-${Date.now()}@example.test`);await pb.goto('/');await register(pb,'Yazar B',`read-b-${Date.now()}@example.test`);
    const group=await (await a.request.post('/api/squads',{data:{name:'Okunmamış denemesi'}})).json();const invite=await (await a.request.post(`/api/squads/${group.id}/invite`,{data:{}})).json();await b.request.post('/api/squads/join',{data:{token:invite.token}});
    await a.request.post('/api/squads',{data:{name:'Başka grup'}});await pa.reload();await pb.reload();
    await pb.getByRole('button',{name:/Okunmamış denemesi/}).click();await pb.getByLabel('Mesaj',{exact:true}).fill('Sohbette yeni bir mesaj var');await pb.getByRole('button',{name:'Gönder',exact:true}).click();
    const row=pa.locator('.group-row').filter({hasText:'Okunmamış denemesi'});await expect(row.getByLabel('1 okunmamış mesaj',{exact:true})).toBeVisible();await expect(pa.locator('.group-row').first()).toContainText('Okunmamış denemesi');await expect(row).toContainText('Sohbette yeni bir mesaj var');
    await row.click();await expect(pa.getByText('Sohbette yeni bir mesaj var',{exact:true})).toBeVisible();await expect.poll(async()=>{const data=await (await a.request.get(`/api/squads/${group.id}`)).json();return data.unread;}).toBe(0);
  }finally{await a.close();await b.close();}
});

test('blocked user management lives in profile and blocked posts stay out of the feed',async({page,browser})=>{
  const other=await browser.newContext({baseURL:'http://127.0.0.1:3177'});
  try{
    await page.goto('/');await register(page,'Profil Testi',`blocked-ui-${Date.now()}@example.test`);
    const registration=await other.request.post('/api/auth/register',{data:{name:'Engellenen kişi',email:`blocked-other-${Date.now()}@example.test`,password:'test-blocked-password-2026'}});const person=(await registration.json()).user;
    await other.request.post('/api/social',{data:{activity:'Engel kontrol ilanı',tag:'Kahve',location:'İstanbul',timeframe:'Yarın',lookingFor:'2 kişi'}});
    await page.context().request.post('/api/social/block',{data:{userId:person.id,blocked:true}});
    await page.getByRole('button',{name:'Akış',exact:true}).click();await expect(page.getByText('Engel kontrol ilanı',{exact:true})).toHaveCount(0);
    await expect(page.getByText('Engellenen kullanıcılar',{exact:true})).toHaveCount(0);await expect(page.getByText('İlanlarım ve engellenenler',{exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:'Ayarlar',exact:true}).click();await page.getByText('Engellenen kullanıcılar',{exact:true}).click();await expect(page.getByText('Engellenen kişi',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Engeli kaldır',exact:true}).click();await expect(page.getByText('Engellediğin kullanıcı yok.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Ayarları kapat',exact:true}).click();
    await page.getByRole('button',{name:'Akış',exact:true}).click();await expect(page.getByText('Engel kontrol ilanı',{exact:true})).toBeVisible();
  }finally{await other.close();}
});

test('published events can be edited and cancelled',async({page})=>{
 await page.goto('/');await register(page,'Etkinlik Testi',`events-edit-${Date.now()}@example.test`);await page.getByRole('button',{name:'Etkinlikler',exact:true}).click();await page.getByRole('button',{name:'Etkinlik ekle',exact:true}).click();
 await page.getByLabel('Etkinlik adı',{exact:true}).fill('İlk etkinlik');await page.getByLabel('Etkinlik tarihi',{exact:true}).fill('2026-11-20');await page.getByLabel('Etkinlik saati',{exact:true}).fill('18:00');await page.getByLabel('Etkinlik yeri',{exact:true}).fill('Park');await page.getByRole('button',{name:'Etkinliği yayımla',exact:true}).click();
 const event=page.locator('article').filter({hasText:'İlk etkinlik'});await event.getByText('Etkinliği yönet',{exact:true}).click();await event.getByRole('button',{name:'Düzenle',exact:true}).click();await page.getByLabel('Etkinlik adı',{exact:true}).fill('Güncellenen etkinlik');await page.getByRole('button',{name:'Değişiklikleri kaydet',exact:true}).click();await expect(page.getByRole('heading',{name:'Güncellenen etkinlik',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Etkinliği iptal et',exact:true}).click();await expect(page.getByRole('heading',{name:'Güncellenen etkinlik',exact:true})).toHaveCount(0);
});

test('a saved memory can be published and permanent photo deletion frees storage',async({page})=>{
  await page.goto('/');await register(page,'Anı Paylaşım Testi',`publish-${Date.now()}@example.test`);
  await expect(page.getByRole('heading',{name:'Sohbetler',exact:true})).toBeVisible();
  const response=await page.context().request.post('/api/media',{headers:{'Content-Type':'image/png'},data:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8Z0AAAAASUVORK5CYII=','base64')});expect(response.ok()).toBeTruthy();const photo=await response.json();expect(photo.url).toMatch(/^\/api\/media\//);
  await page.context().request.put('/api/state/memories',{data:{revision:0,value:[{id:'share-ui',title:'Paylaşılacak anı',date:'2026-01-01',squadId:'',squadName:'Test grubu',venue:'Park',photos:[photo.url],coverImage:photo.url,attendees:[],category:'Buluşma',recap:{notes:'Güzel bir gündü',mvp:'',vibeScore:'',funniestMoment:''}}]}});
  await page.getByRole('button',{name:'Anılar',exact:true}).click();await page.getByRole('button',{name:/Test grubu.*Paylaşılacak anı/}).click();await page.getByRole('button',{name:'Akışta paylaş',exact:true}).click();await page.getByRole('button',{name:'Onayla ve paylaş',exact:true}).click();await expect(page.getByText(/Anın Akış’ta paylaşıldı/)).toBeVisible();
  await page.keyboard.press('Escape');await page.getByRole('button',{name:'Akış',exact:true}).click();await page.getByLabel('Akış görünürlüğü',{exact:true}).selectOption('all');await expect(page.getByRole('heading',{name:'Paylaşılacak anı',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Anılar',exact:true}).click();await page.getByRole('button',{name:/Test grubu.*Paylaşılacak anı/}).click();await page.getByRole('button',{name:'Seçili fotoğrafı sil',exact:true}).click();await page.getByRole('button',{name:'Kalıcı olarak sil',exact:true}).click();
  await expect.poll(async()=> (await (await page.context().request.get('/api/media/usage')).json()).files).toBe(0);await expect(page.getByText('Fotoğraf Havuzu (0)',{exact:true})).toBeVisible();
});

test('older chat messages load without losing the current conversation',async({page})=>{
  await page.goto('/');await register(page,'Geçmiş Testi',`chat-history-${Date.now()}@example.test`);const group=await (await page.context().request.post('/api/squads',{data:{name:'Geçmiş grubu'}})).json();
  for(let i=1;i<=80;i++)await page.context().request.post(`/api/squads/${group.id}/action`,{data:{action:'message',text:`Geçmiş mesaj ${i}`}});
  await page.reload();await page.getByRole('button',{name:/Geçmiş grubu/}).click();await expect(page.getByText('Geçmiş mesaj 80',{exact:true})).toBeVisible();await expect(page.getByText('Geçmiş mesaj 1',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Önceki mesajları yükle',exact:true}).click();await expect(page.getByText('Geçmiş mesaj 1',{exact:true})).toHaveCount(1);await expect(page.getByText('Geçmiş mesaj 80',{exact:true})).toHaveCount(1);await expect(page.getByRole('button',{name:'Önceki mesajları yükle',exact:true})).toHaveCount(0);
});

test('account export downloads private data and deletion returns the disposable user to sign in',async({page},testInfo)=>{
  await page.goto('/');await register(page,'Veri Testi',`privacy-ui-${Date.now()}@example.test`);
  await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
  await page.getByText('Verilerim ve hesap silme',{exact:true}).click();
  await page.getByLabel('Veri işlemleri için mevcut şifre',{exact:true}).fill('e2e-only-password-2026');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Verilerimi indir',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('vibecheck-verilerim.json');
  await expect(page.getByLabel('Veri işlemleri için mevcut şifre')).toHaveValue('');
  await page.getByRole('button',{name:'Hesabımı silmek istiyorum',exact:true}).click();
  await expect(page.getByRole('button',{name:'Hesabımı kalıcı olarak sil',exact:true})).toBeDisabled();
  await page.getByLabel('Veri işlemleri için mevcut şifre',{exact:true}).fill('e2e-only-password-2026');
  await page.getByLabel('Hesap silme onayı',{exact:true}).fill('HESABIMI SİL');
  await page.screenshot({path:testInfo.outputPath('account-data-controls.png'),fullPage:true});
  await page.getByRole('button',{name:'Hesabımı kalıcı olarak sil',exact:true}).click();
  await expect(page.getByRole('button',{name:'Yeni hesap oluştur',exact:true})).toBeVisible();
});

test('icon navigation stays accessible and the vibe dice saves a real outing',async({page})=>{
  await page.goto('/');await register(page,'Zar Testi',`dice-${Date.now()}@example.test`);
  const nav=page.getByRole('navigation',{name:'Ana gezinme'});
  await expect(nav).toHaveText('');
  await nav.getByRole('button',{name:'Akış',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Akış',exact:true})).toBeVisible();
  await nav.getByRole('button',{name:'Ana sayfa',exact:true}).click();
  await page.getByRole('button',{name:'Yapacak bir şey bulamadım',exact:false}).click();await page.getByRole('button',{name:/^Solo/}).click();await page.getByRole('button',{name:/^Sürpriz yap/}).click();await page.getByRole('button',{name:/^Fark etmez/}).click();await page.getByRole('button',{name:'Hazır fikir kataloğu',exact:true}).click();await page.getByRole('button',{name:'Solo Kendime zaman',exact:true}).click();await page.getByRole('button',{name:'Outdoor Açık hava',exact:true}).click();await expect(page.locator('.idea-card')).not.toHaveCount(0);
  const chosen=await page.locator('.idea-card h4').first().innerText();await page.getByRole('button',{name:'Tek başıma yap',exact:true}).first().click();await expect(page.locator('.plan-entry').filter({hasText:chosen})).toBeVisible();
});

test('group details open from the name, photo upload replaces the placeholder and member profiles open',async({page},testInfo)=>{
 await page.goto('/');await register(page,'Fotoğraf Üyesi',`group-photo-${Date.now()}@example.test`);
 await page.getByRole('button',{name:'Yeni grup',exact:true}).click();await page.getByLabel('Grup adı',{exact:true}).fill('Fotoğraflı grup');await page.getByRole('button',{name:'Grup oluştur',exact:true}).click();
 await expect(page.getByText('Grup bilgileri ve geçmiş',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Fotoğraflı grup grup bilgileri',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Grup bilgileri',exact:true});await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Davet bağlantısını paylaş',exact:true})).toBeVisible();
 const image=await page.screenshot({clip:{x:0,y:0,width:32,height:32}});
 await dialog.getByLabel('Grup fotoğrafı seç',{exact:true}).setInputFiles({name:'group.png',mimeType:'image/png',buffer:image});
 await expect(dialog.getByLabel('Fotoğraf kadrajı',{exact:true})).toBeVisible();
 await dialog.getByRole('slider',{name:'Yakınlaştır',exact:true}).press('ArrowRight');
 await dialog.getByRole('button',{name:'Kadrajı kaydet',exact:true}).click();
 await expect(dialog.locator('.group-info-identity img')).toBeVisible();
 await dialog.locator('.member-profile-button').first().click();
 await expect(page.getByRole('dialog',{name:'Üye profili',exact:true})).toBeVisible();await page.getByRole('dialog',{name:'Üye profili',exact:true}).getByRole('button',{name:'Kapat',exact:true}).click();
 await dialog.getByText('Plan geçmişi (0)',{exact:true}).click();await expect(dialog.getByText('Henüz kesinleştirilmiş bir plan yok.',{exact:true})).toBeVisible();
 await page.screenshot({path:testInfo.outputPath('group-information.png'),fullPage:true});
 await dialog.getByRole('button',{name:'Fotoğrafı kaldır',exact:true}).click();await expect(dialog.locator('.group-info-identity img')).toHaveCount(0);
 await dialog.getByRole('button',{name:'Grup bilgilerini kapat',exact:true}).click();await expect(dialog).toHaveCount(0);
});

test('feed visibility controls replace type tabs and events use compact add and time controls',async({page})=>{
 await page.goto('/');await register(page,'Filtre Testi',`visibility-${Date.now()}@example.test`);
 const body={activity:'Açık çağrı testi',tag:'Test',location:'Park',timeframe:'Yarın',lookingFor:'2',audience:'public'};
 await page.context().request.post('/api/social',{data:body});await page.context().request.post('/api/social',{data:{...body,activity:'Arkadaş çağrısı testi',audience:'friends'}});
 await page.getByRole('button',{name:'Akış',exact:true}).click();await expect(page.getByRole('button',{name:'Spontane Çağrılar',exact:true})).toHaveCount(0);
 await page.getByLabel('Akış görünürlüğü',{exact:true}).selectOption('public');await expect(page.getByText('Açık çağrı testi',{exact:true})).toBeVisible();await expect(page.getByText('Arkadaş çağrısı testi',{exact:true})).toHaveCount(0);
 await page.getByLabel('Akış görünürlüğü',{exact:true}).selectOption('friends');await expect(page.getByText('Arkadaş çağrısı testi',{exact:true})).toBeVisible();await expect(page.getByText('Açık çağrı testi',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Etkinlikler',exact:true}).click();await expect(page.getByRole('button',{name:'Etkinlik ekle',exact:true})).toHaveText('');await expect(page.getByRole('button',{name:'Düzenlediklerim',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Etkinlik zamanı filtresi',exact:true}).click();await page.getByRole('button',{name:'Geçmiş Katıldığın günlere geri dön',exact:true}).click();await expect(page.getByRole('dialog',{name:'Etkinlik zamanı',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Etkinlik zamanı filtresi',exact:true}).click();await expect(page.getByRole('button',{name:'Geçmiş Katıldığın günlere geri dön',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'Zaman filtresini kapat',exact:true}).click();
 await page.getByRole('button',{name:'Anılar',exact:true}).click();await expect(page.getByText('Buluşma fişi oluştur',{exact:true})).toHaveCount(0);
});

test('settings owns preferences and group plans have a separate meeting point and mute switch',async({page})=>{
 await page.goto('/');await register(page,'Akıcı Plan',`smooth-${Date.now()}@example.test`);
 await page.getByRole('button',{name:'Ayarlar',exact:true}).click();await expect(page.getByRole('dialog',{name:'Ayarlar',exact:true})).toBeVisible();await expect(page.getByLabel('Konumun (semt veya şehir)',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Ayarları kapat',exact:true}).click();
 await page.getByRole('button',{name:'Yeni grup',exact:true}).click();await page.getByLabel('Grup adı',{exact:true}).fill('Akıcı grup');await page.getByRole('button',{name:'Grup oluştur',exact:true}).click();
 await page.getByRole('button',{name:'Plan',exact:true}).click();await page.getByLabel('Etkinlik fikri',{exact:true}).fill('Kahve');await page.getByRole('button',{name:'Devam',exact:true}).click();await page.getByRole('button',{name:'Yarın',exact:true}).click();await page.getByRole('button',{name:'Devam',exact:true}).click();await expect(page.getByTestId('place-map').locator('.leaflet-tile-pane')).toBeAttached();await page.getByTestId('place-map').click({position:{x:120,y:120}});await page.getByLabel('Seçilen yerin adı',{exact:true}).fill('Ana giriş');await page.getByRole('button',{name:'Devam',exact:true}).click();await page.getByRole('button',{name:'Bitir · Sohbete gönder',exact:true}).click();await expect(page.getByLabel('Sohbetteki plan',{exact:true})).toContainText('Ana giriş');
 await page.getByRole('button',{name:'Akıcı grup grup bilgileri',exact:true}).click();await page.getByRole('button',{name:'Grup bildirimlerini sessize al',exact:true}).click();await expect(page.getByRole('button',{name:'Grup bildirimlerini aç',exact:true})).toBeVisible();
});
