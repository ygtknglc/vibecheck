# VibeCheck

**English:** Social app for making plans with friends: swipe through activity ideas, vote as a group,
chat and let the app find a time everyone is free. Suggestions are ranked by a multilingual
sentence-embedding model (multilingual-e5-small), fine-tuned on Turkish and English activity
descriptions and served locally, so no user data leaves the server. Fine-tuning raised Recall@5 on 848
held-out queries from 53.7% to 64.6%. Built with TypeScript, React 19,
Express and SQLite.

*Türkçe açıklama aşağıda.*

Yapacak bir şey bulmak, arkadaşlarla planlamak ve yeni insanlarla buluşmak için sosyal uygulama.
React 19, Express 4, SQLite ve TypeScript kullanır. Node.js 24 ve npm önerilir.

## Sıkıldım akışı

Ana sayfadaki “Yapacak bir şey bulamadım” butonu kimlerle, nasıl bir ortamda ve hangi bütçeyle
olduğunu sorar, fotoğraflı kartlar getirir. Sağa kaydırmak beğenir, sola kaydırmak geçer.
Beğendiklerin arasından son kararı verirsin; uygulama bunu yapabileceğin yerleri kendi haritasında gösterir.
Konum, Ayarlar’daki “Konumun (semt veya şehir)” alanından alınır.

Seçtiğin fikir için “Oylama linki oluştur” ile hesabı olmayan arkadaşlarının da oy verebildiği bir
sayfa (`/p/<token>`) üretebilirsin; oy gelince bildirim alırsın.

## Öneri modeli

Öneriler çok dilli bir cümle embedding modeliyle (`multilingual-e5-small`) sıralanır. Model, uygulamanın
etkinlik kataloğundan üretilen Türkçe ve İngilizce örneklerle fine-tune edilir ve sunucuda yerel olarak
çalışır; kullanıcı verisi dışarı gönderilmez. Model iki şey hesaplar:

- **Bağlam:** seçilen kişi, açık/kapalı mekân, mevsim ve saat için hangi etkinlik uygun.
- **Swipe geçmişi:** beğenilen kartlara yakın fikirler öne çıkar, sola kaydırılanlara yakın olanlar geri düşer.
  Son karar ve oylar, tek bir sağa kaydırmadan daha çok sayılır.

Fine-tune, eğitimde görülmemiş 848 sorguda Recall@5 değerini %53,7'den %64,6'ya çıkardı (MRR@10: 0,517 → 0,565).
Eğitim hattı, veri seti ve ölçüm sonuçları için bkz. [`training/README.md`](training/README.md).
Fine-tune edilmiş model `models/ygtknglc/vibecheck-e5-small` içinde yoksa temel model kullanılır.

## Grup planı

Grup sohbetindeki “+” tek ekranda üç soru sorar: ne yapalım, ne zaman, nerede. Fikre göre yer
önerilir; seçmezsen ilk öneri kullanılır. Arkadaşlar fikir ekler, sonra fikir, saat ve yer için
oylanır ve plan kesinleşir.

## Lisans

MIT, bkz. `LICENSE`. Harita verisi © OpenStreetMap katkıcıları, mekân listesi Wikidata (CC0).

Öneriler API anahtarı istemez. Yerel öneri modelini bir kez indirin (yaklaşık 135 MB, `models/` içine):

    npm run model:download

Model yoksa öneriler onsuz hesaplanır. Eski yapay zekâ akışı için `GEMINI_API_KEY` isteğe bağlıdır.
Gerçek yer adları OpenStreetMap servislerinden (Photon, Overpass, Nominatim) gelir; yayına
almadan önce kendi sunucunuzu veya ücretli bir sağlayıcıyı seçin.

## Yerel çalıştırma

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Uygulama: http://localhost:3000. İlk açılışta kendi hesabını oluştur.
En az 10 karakterli şifre gerekir. Şifreler scrypt ile tuzlanarak saklanır.
Oturum çerezleri HttpOnly ve SameSite=Strict; üretimde Secure olarak ayarlanır.

Ana ekrandaki öneriler ve grup anketindeki zar menüsü, anahtar gerektirmeyen etkinlik kataloğunu kullanır.
Eski yapay zekâ öneri akışı için `.env.local` içinde `GEMINI_API_KEY` ayarlanabilir.
Gerçek mekân araması için Google Cloud projesinde Places API (New) etkinleştirip
`GOOGLE_PLACES_API_KEY` ayarla. Anahtarları yalnızca sunucu kullanır.
Anahtar yoksa ilgili özellik açıklayıcı hata verir; adres veya puan uydurmaz.
Arama şehrini Profil sekmesinden değiştirebilirsin.
[Places Text Search belgeleri](https://developers.google.com/maps/documentation/places/web-service/text-search).

## Çalışan temel akış

1. Grup oluştur ve grup sahibi olarak davet bağlantısını paylaş.
2. Başka bir kullanıcı bağlantıyı açıp giriş yaparak gruba katılır.
3. Üyeler fikir ekleyip birden çok fikre oy verebilir.
4. Her üye kendi müsaitlik aralıklarını bildirir; gece yarısı geçişi için bitişi ertesi güne seçer.
5. Herkes oyunu ve müsaitliğini bildirdiğinde sistem en çok oy alan fikri, en erken ortak gelecek zaman aralığıyla otomatik kesinleştirir. Eşit oyda fikri daha az planda seçilmiş üyeye öncelik verilir; aynı planı yeniden açmak yeni bir sıra tüketmez. Ortak zaman yoksa plan kesinleşmez.
6. Plan takvim dosyası olarak indirilebilir. Grup sohbeti ve verileri yaklaşık 4 saniyede güncellenir.

Plan kesinleştiğinde herhangi bir grup üyesi “Planı değiştir” ile yeniden açabilir.
Yeniden açılan plan kendiliğinden tekrar kesinleşmez; üyeler en çok oy alan fikirlerden
birini ve herkesin uygun olduğu bir aralığı seçebilir. Fikri değiştirmek için oylamayı
yeniden açmak da mümkündür: oylar korunur, müsaitlikler yeniden istenir.
Grup sahibi tekrar zaman seçimini açtığında otomatik kesinleştirme etkinleşir.
Yeni bir üye katıldığında plan yeniden açılır; yeni üyenin müsaitliği gerekir.
Davet tokeni bilen giriş yapmış kullanıcı gruba katılabilir. Tokenler rastgele üretilir;
`POST /api/squads/:id/invite` üzerinde `{"rotate":true}` göndererek grup sahibi eski daveti geçersiz kılabilir.

Buluşma çağrıları arkadaşlara özel veya herkese açık yayımlanır; varsayılan arkadaşlara özeldir.
İlgi tepkisi katılım talebinden ayrıdır: çağrıyı açan kişi talepleri kabul veya reddeder.
Kesin buluşma bilgileri yalnızca çağrının sahibi ve kabul edilen katılımcılar tarafından görülebilir.
Grup sohbetinin üzerindeki tek kompakt özet kesinleşen başlık, saat ve yeri gösterir. Ayrıntılar ve anket ayrı bir panelde açılır; öneriler panel içinde ayrı görünüme geçer. Sohbetin kaydırma konumu korunur; panel açıkken mesajlar okundu sayılmaz; plan değişiklikleri sohbet geçmişinde saklanır.
Öneri filtreleri Filtrele düğmesinden açılır: ortam, 1–2 / 3–4 saat / süre fark etmez, $ / $$ / $$$ ve Duo / Lovers / Kalabalık ekip. Duo iki arkadaş, Lovers çift, kalabalık ekip en az üç kişi içindir. Bütçe simgeleri göreli harcama düzeyidir; canlı fiyat değildir. Gizlenenler hesap bazında saklanır.
Öneriden tek başına yapma, açık gruba fikir ekleme veya çağrı taslağına geçme seçenekleri vardır.
Kullanıcı adıyla arama ve karşılıklı arkadaşlık onayı vardır. Kullanıcı adları profilden değiştirilebilir.
Arkadaşlar veya herkese açık bir çağrıdan gelen kişiler özel mesaj başlatabilir; geçmiş 50 mesajlık sayfalarla saklanır.
Yabancılar ilk mesajı istek olarak gönderir. Alıcı kabul etmeden ikinci mesaj veya yanıt gönderilemez.
Konuşmaların okunmamış sayacı vardır; okuma yalnızca görüntülenen mesaj üzerinden ilerler.
Konuşma içinden engelleme ve alınan belirli bir mesajı nedeni ile bildirme desteklenir.
Yalnızca bildirilen mesaj yetkili inceleme ekranına alınır; bütün özel konuşma paylaşılmaz.
Engelleme hem akışta hem arkadaş aramasında hem özel mesajlarda iki yönde uygulanır.
Etkinlikler düzenleyicilerin yayımladığı ortak katalogdur. Katılım belirtme, gruba gönderme ve arkadaşlara duyurma ayrı işlemlerdir.
Düzenleyici profilinde yalnızca ad, kullanıcı adı ve yayımlanmış etkinlikler gösterilir.
Etkinlik bildirimleri yetkili inceleme ekranına ulaşır; düzenleme ve iptallerde katılımcılara bildirim gider.
Güncel katalog yaklaşan etkinlikleri gösterir; geçmiş etkinlikler ayrı sekmededir.
Düzenleyici etkinliğini düzenleyebilir veya iptal edebilir. Önceki kişisel etkinlikler ayrı bağlantı altında korunur.
Grup planı tamamlanınca katılımcılara anı albümü açılır. Kişisel öneri ve etkinlik katılımı tamamlandığında da fotoğraf istenir.
Fotoğraf bekleyen buluşmalar Anılar içindeki listede görünür. Hatırlatmalar 24 saat ertelenebilir; ertelenenler ayrıca açılabilir. Anı albümleri açıkça paylaşılmadıkça kişiseldir.
Fotoğraflar cihazda küçültülür, sunucuda hesaba özel dosya olarak saklanır.
Dosya başına 8 MB, hesap başına 200 MB ve 1000 dosya sınırı vardır. Aynı dosya tekrar yüklenmez.
Fotoğraf silme onayından sonra dosya, bu hesaptaki albümler ve Akış paylaşımlarındaki referansları kaldırılır; kota boşalır. Eski yedekler bu işlemle değiştirilmez.
Rota noktalarını kullanıcı ekler; kuş uçuşu yakınlığa göre taslak sıralama yapılır,
gerçek ulaşım bilgisi için Google Maps açılır.

## Kontrol

```sh
npm run lint
npm test
npm run build
npm audit
npx playwright install chromium
npm run test:e2e
```

Testler geçici SQLite dosyası ve ayrı yerel sunucu kullanır; ana veritabanını değiştirmez.
Hesap izolasyonu, oturum iptali, CSRF kaynağı kontrolü, grup üyeliği, ortak sohbet,
oylama, plan kilitleme ve aralık kesişimi denetlenir. Ek kayıt testleri bağlantı kesintisi,
yanıt kaybı, güvenli tekrar deneme, eşzamanlı düzenleme, yerel depolama hatası,
sekme kopyalama ve sürüm çakışması çözümünü kapsar.

## Veri ve üretim

`DB_PATH` varsayılan olarak `vibecheck.db` dosyasını gösterir. Şema kurulumu mevcut veriyi
silmeden eksik tabloları/sütunları ekler. Eski örnek kayıtlar hesaba atanmaz ve kullanıcılara gösterilmez.
Kişisel belge kayıtları revizyon kontrolü kullanır; eski sekme yeni verinin üzerine yazamaz.
Üstteki kayıt göstergesi kaydediliyor/kaydedildi/hata/bağlantı durumlarını gösterir.
Kişisel değişiklikler hesap ve sekme bazında cihazda taslak olarak korunur; ağ gelince
sunucu sürümü kontrol edilerek yeniden kaydedilir. Grup, mesaj, fikir, müsaitlik,
ilan, etkinlik, anı ve rota form metinleri ekran değişiminde ve yenilemede korunur.
Çakışmada yerel taslak ve sunucu sürümü karşılaştırılabilir. Kullanıcı kendi sürümünü
kaydedebilir veya taslağını indirerek sunucu sürümüne geçebilir. Yeni bir çakışma
çıkarsa tekrar seçim gerekir; koşulsuz üzerine yazma yapılmaz.

Mesaj/ilan/beğeni gibi işlemler istek kimliğiyle sunucuya gönderilir. SQLite işlemi ve
istek makbuzu aynı transaction içinde kaydedilir. Yanıt kaybolsa bile aynı istek kimliğiyle
tekrar denemek ikinci mesaj/ilan veya tersine dönmüş bir beğeni oluşturmaz. Bekleyen
bu işlemler kayıt panelinden manuel tekrar denenir. Sunucunun reddettiği işlemler
ayrıca gösterilir; form metni silinmez. Kayıt sürerken yazılan yeni metin korunur.
Çıkış öncesinde kaydedilmemiş kişisel değişiklikler denetlenir.

Taslaklar tarayıcının yerel depolamasındadır; depolama kapalı/doluysa koruma hatası görünür.
Tarayıcı verilerini silmek yerel taslakları da siler. Web Locks destekleyen tarayıcılarda
çoğaltılan sekmelerin taslakları da birbirinden ayrılır. Web Locks yoksa taslaklar
sekme oturumunda tutulur; yenilemede korunur, sekme kapatılınca kaybolabilir. Çevrimdışı uygulama kabuğu/PWA önbelleği
yoktur; sayfanın yeniden açılması için sunucuya erişmek gerekir. Kayıt sistemi, uygulama
yeniden açıldığında saklanan taslakları geri yükler.

```sh
npm run backup
npm run build
npm start
```

Yedekler `backups/` altında veritabanı ve `uploads/` içeren klasörler olarak oluşturulur.
Sunucu açıkken varsayılan olarak 24 saatte bir otomatik yedek alınır; bilgisayar kapalıyken çalışmaz.
`npm run backup:verify -- /tam/yedek/klasoru` yedeği geçici alanda geri yükleyip kontrol eder.
Asıl geri yükleme için sunucuyu durdur, mevcut veritabanı ve fotoğrafları ayrıca sakla.
Yedekteki `database.db` dosyasını `DB_PATH` konumuna, `uploads/` içeriğini `MEDIA_DIR` konumuna geri koy.
Önceki veritabanına ait `-wal` ve `-shm` dosyalarını da ayrıca saklayıp hedef konumdan kaldır; ardından sunucuyu başlat.
Üretimde `APP_URL` değerini gerçek HTTPS origin olarak, gerekiyorsa `HOST=0.0.0.0` ayarla.
SQLite için kalıcı disk ve tek uygulama süreci kullan. TLS sağlayan ters proxy arkasında çalıştır.
`GET /health` sağlık kontrolüdür. Gizli anahtarları ve veritabanını depoya ekleme.

## Eklenen yönetim özellikleri

- Grup adı/açıklaması düzenleme, sahiplik devri, üye çıkarma ve gruptan ayrılma.
- Son üye ayrılınca arşivleme ve sahibinin grubu geri yüklemesi.
- Süreli davetler, davet yenileme; tamamlanan/iptal edilen son 30 planın geçmişi.
- Tamamlanan plana katılmış üyelerin kişisel anıya dönüştürmesi.
- Uygulama içi bildirimler ve uygulama açıkken yaklaşan plan hatırlatmaları.
- İlan düzenleme, süre sonu, arşiv/geri yükleme, yorum, engelleme ve şikâyet.
- Profil adı, aktif oturumları görme ve diğer oturumları kapatma.
- Mobil form taslakları, klavye ile pencere kontrolü ve azaltılmış hareket tercihi.

## E-posta ve moderasyon

Yerel kullanımda e-posta servisi zorunlu değildir. Gerçek doğrulama ve şifre sıfırlama
bağlantıları için `APP_URL`, `MAIL_API_KEY` ve doğrulanmış `MAIL_FROM` gerekir.
Servis yapılandırılmadığında arayüz gönderimin kullanılamadığını belirtir.
`MAIL_TRANSPORT=outbox` yalnızca geliştirme/test içindir; e-posta göndermez.
Bağlantılar süreli ve tek kullanımlıktır; şifre sıfırlama mevcut tüm oturumları kapatır.
Gerçek e-posta teslimatı bu projedeki otomatik testlerde dış servise gönderilmez.

Şikâyet yönetimi, e-postası doğrulanmış ve `ADMIN_EMAILS` listesinde bulunan hesapların
profilinde görünür. Moderatörün kaldırdığı ilanı sahibi geri açamaz.

## Kapsam ve sınırlar

Şimdiki hedef bilgisayar üzerinde kullanımdır. Sunucu `npm run dev` ile açık kalmalıdır.
AI ve gerçek mekân araması kendi API anahtarlarını gerektirir. Bildirimler uygulama içindedir;
arka planda mobil push gönderimi, birebir mesajlaşma ve harici etkinlik sağlayıcısı yoktur.
Tam çevrimdışı açılış/PWA önbelleği yoktur; mevcut taslaklar bağlantı gelince geri yüklenir.
Bazı eski prototip bileşenleri kaynakta korunur ve tam Türkçe dil birliği tamamlanmamıştır.
Gerçek grup akışı `src/components/SquadsWorkspace.tsx` ve `server/groups.ts` üzerinden yürür.

## Sohbetten planlama ve harita

Gruplar sohbet ekranıyla açılır. Sohbetin üstündeki Yeni plan yap / Plan anketi düğmesi
fikirleri, çoklu oyları ve müsaitlik takvimini açar. Her üye fikir ekleyebilir; fikirlerine
haritadan bir buluşma noktası iliştirebilir. Takvimden birden fazla gün ve yarım saatlik
saat aralıkları seçilebilir; gece yarısını geçen aralıklar için Bitiş ertesi gün işaretlenir.
Yönetim ve eski planlar Grup bilgileri ve geçmiş bölümündedir.

Etkinlik ekle formunda veya gruba gönderirken buluşma noktası haritadan seçilebilir.
Konum, sohbet mesajındaki harita bağlantısıyla paylaşılır. Rota noktalarında da koordinat
yazmak yerine harita kullanılır. Harita görselleri OpenStreetMap üzerinden yüklenir ve
internet gerektirir; cihaz konumu otomatik istenmez. Haritayı sürükleyip yakınlaştırabilir,
tıklayabilir veya klavyeyle gezinip Haritanın merkezini seç düğmesini kullanabilirsin.

## Plan aşamaları, sohbet ve yer araması

Yeni planlar fikir toplama → oylama → zaman seçimi aşamalarını izler. Grup sahibi
bir sonraki aşamayı açar; beklenen üyeler isimleriyle gösterilir. Fikir toplamaya dönüş
oyları ve müsaitlikleri sıfırlar; arayüz bunu onaylamadan önce açıklar. Fikir eklemek
artık otomatik oy sayılmaz. Mevcut eski planların aşaması oy ve müsaitlik verilerinden belirlenir; kayıtlı oylar korunur. Takvimde kendi uygunluğun çerçeveyle, ortak günler yeşille gösterilir.

Grup listesinde son mesaj, son hareket tarihi ve okunmamış sayı görünür. Liste son
harekete göre sıralanır. Okunma işareti hesap bazındadır; yalnızca görünür sohbetin
sonuna ulaşıldığında, görülen son mesaj kimliğiyle ilerler. Eski bir okuma isteği yeni
mesajları okundu saymaz. Sohbet geçmişi kalıcı `group_messages` tablosunda tutulur ve 50 mesajlık sayfalarla yüklenir. Eski kayıtlı mesajlar başlangıçta taşınır; önceki sürümlerde zaten silinmiş mesajlar geri getirilemez.

Haritada yer adıyla arama ve seçilen noktadan adres isteme Photon üzerinden yapılır.
İstekler kullanıcı Ara / Bu noktanın adresini getir düğmesine bastığında gönderilir;
her tuşta istek yapılmaz. Sonuçlar önbelleğe alınır ve istek sayısı sınırlandırılır.
Yer adı ve adres gönderim öncesinde görünür, yer adı elle değiştirilebilir.
Photon'un ortak sunucusu kişisel, düşük hacimli kullanım içindir; erişilebilirlik
garantisi yoktur. [Photon kullanım açıklaması](https://github.com/komoot/photon#demo-server).
Arama/adres hizmeti çalışmasa da haritadan tıklama ve elle ad verme kullanılabilir.

## Etkinlik, anı ve depolama yönetimi

Etkinlikler düzenlenebilir; Sil işlemi etkinliği arşive taşır, Arşivi aç üzerinden geri
getirilebilir. Düzenleme ve arşivleme mevcut revizyon kontrollü kayıt sistemini kullanır.
Anket zaman aşamasına ancak gruptaki her üye en az bir seçeneğe oy verdiğinde geçer;
sunucu, eski arayüz veya doğrudan isteklerde de bu kuralı uygular.

Anı albümündeki Akışta paylaş düğmesi kapsamı açıklayan onaydan sonra başlık, grup adı,
yer, notlar ve fotoğrafları yayımlar. Katılımcı listesi yayımlanmaz. Paylaşım sunucudaki
kişisel albümden oluşturulur; aynı albüm tekrar paylaşıldığında yeni kopya yerine mevcut
gönderi güncellenir. Akış filtreleri sunucuda sayfalanır. Fotoğraflar paylaşımın görünürlük
ve engelleme kurallarını kontrol eden ayrı bir uçtan sunulur; özel dosya adresi herkese açılmaz.

Kalıcı fotoğraf silme önce albümün kaydedilmesini bekler, sonra bütün kişisel albüm ve
paylaşım referanslarını kaldırır. Silinen dosya yeniden yüklenirse yeni kimlik alır;
eski silme isteğinin tekrarı yeni yüklemeyi silemez. Dosya temizliği yarıda kalırsa sunucu
başlangıcında tekrar denenir. Silme öncesi yedeklerde bulunan fotoğraflar yedeklerin parçası
olarak kalır. Elle gömülmüş eski fotoğraflar için de referans temizliği desteklenir.

## Tarayıcı güvenlik sınırları

Üretim sunucusu Content-Security-Policy ile betikleri ve API bağlantılarını aynı
kaynakla sınırlar; nesne gömme, dış form gönderimi ve sayfanın iframe içinde
çalıştırılması engellenir. Harita görselleri için HTTPS resimler; mevcut görsel
için data/blob kaynakları açıktır. Kamera, mikrofon ve konum
izinleri kapalıdır. Geliştirmede Vite HMR için CSP uygulanmaz.
Oturum gerektiren tüm veri değiştirme yolları (hesap ve kişisel kayıtlar dahil)
hesap başına dakikada 120 istekle sınırlıdır; limit yanıtında Retry-After döner.
Giriş ve şifre kurtarma yollarının ayrıca kendi deneme sınırları vardır.
Bu bellek içi limitler tek sunucu süreci içindir; birden fazla sunucuya geçerken
paylaşılan bir hız sınırlayıcı gerekir.

## Planlama onayları ve son tarih

Oylama açılırken varsayılan son tarih 24 saat sonrasıdır. Grup sahibi oylama
panelinden süreyi değiştirebilir. Son tarih sunucuda izlenir; tarayıcı kapalıyken
de süre dolar. Süre sonunda en az bir oy varsa zaman seçimi oy verenlerle devam
eder. Oy vermeyen üyeler “Zaman seçimine katıl” ile dahil olabilir; hiç oy yoksa
fikir toplama yeniden açılır. Ortak saat denetimi bu turdaki katılımcıları kapsar.
Grup üyeleri diğer üyelerin kesinleşen plana katılım yanıtlarını görebilir.

Kesinleşen her plan sürümü için “Geliyorum / Gelemiyorum” yanıtı alınır. Yeniden
kesinleştirme eski yanıtları sıfırlar; eski plan sürümüne gönderilen yanıt reddedilir.
Katılım yanıtı, oy ve müsaitlikten ayrıdır; yanıt bekleyen kişi katılıyor sayılmaz.

Ortak zaman yoksa en çok kişiye uyan en fazla üç aralık, uygun kişiler,
uyuşmayan kişiler ve henüz müsaitlik bildirmeyenlerle gösterilir. Bu alternatifler
otomatik olarak kesinleşmez. Eşit oy çözümünde geçmiş seçim sayıları grup içinde
kalıcıdır; daha az seçilmiş fikir sahibine sıra verilir. Sayılar da eşitse fikirlerin
mevcut sırası kullanılır. Plan yeniden düzenlenirse eski seçim sayacı düzeltilir.

## Yayına hazırlık

Docker/HTTPS kurulumu ve gerçek yayından önce kapanması gereken işler:
[Üretim hazırlığı ve işletim adımları](docs/production-readiness.md).
`npm run production:check` üretim ayarlarının biçimini kontrol eder.
Henüz alan adı, sunucu, dış alarm ve harici yedek servisi bağlı değildir.
Profilde mevcut şifreyle veri indirme ve hesap silme araçları bulunur.
JSON dışa aktarım fotoğraf dosyalarını içermez; fotoğraflar ayrı indirilir.


Grup adına dokunulduğunda grup bilgi penceresi açılır: üye profilleri, grup
fotoğrafı, davet paylaşımı, yönetim ve plan geçmişi burada bulunur. Üyeler kendi
hesaplarından yükledikleri bir fotoğrafı grup fotoğrafı yapabilir. Fotoğraf yalnızca
mevcut grup üyelerine sunulur; fotoğraf yoksa gruba özel renkli bir doldurucu görünür.
Akış görünürlük filtresi arkadaşlara özel ve herkese açık paylaşımları sunucuda
filtreler; erişim/engelleme kurallarını genişletmez. Etkinlik ekleme + simgesindedir;
geçmiş etkinlikler zaman seçicisinden açılır. Buluşma fişi özelliği kaldırılmıştır.
