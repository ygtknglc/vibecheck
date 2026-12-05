Güncel backend, uzak yedek ve işletim adımları: [backend-operations.md](backend-operations.md).

# VibeCheck yayın hazırlığı

Bu belge yerel hazırlığı ve gerçek yayında doğrulanması gerekenleri ayırır.
Henüz sunucu, alan adı, e-posta hesabı veya harici yedek hedefi kurulmuş değildir.
Docker görüntüsü yerelde Docker bulunmadığından burada çalıştırılmamıştır;
CI akışında yapılandırma kontrolü ve görüntü derlemesi vardır.

## Hazır olan kurulum

- Node 24, React/Express, SQLite, tek uygulama süreci.
- Docker içinde yetkisiz `node` kullanıcısı; uygulama portu internete açılmaz.
- Caddy üzerinden HTTPS; yalnızca proxy adresinin IP başlıklarına güvenilir.
- Veritabanı, fotoğraflar ve yerel yedekler kalıcı Docker diskinde.
- `/health` süreç, `/ready` veritabanı kontrolü yapar. Genel yayında yazılabilir
  veri dizinleri ve en az 100 MB boş alan da kontrol edilir.
- Üretim ayarları eksikse `PUBLIC_DEPLOYMENT=true` ile sunucu başlamaz.
- Şifre hesaplamaları asenkrondur; aynı anda en fazla dört hesaplama yapılır.
- Yeni şema değişiklikleri `schema_migrations` ile transaction içinde kaydedilir.
  Önceki modüllerin idempotent başlangıç şeması korunmuştur; tüm eski şemaların
  ayrı migration dosyalarına taşınması henüz tamamlanmamıştır.

## Sunucu alındığında

1. Alan adı edin, DNS A/AAAA kaydını sunucuya yönlendir. Sunucuya yalnızca
   yönetim erişimi ve 80/443 aç; uygulamanın 3000 portunu açma.
2. Sunucuda Docker Engine ve Compose kullan. Bu klasörü gerçek anahtarlar,
   veritabanları, kullanıcı fotoğrafları ve yedekler olmadan aktar.
3. Proje kökünde `cp deploy/production.env.example .env.production` çalıştır.
   Dosyayı `chmod 600 .env.production` ile koru.
4. `APP_DOMAIN` ve onunla eşleşen HTTPS `APP_URL` gir. Gerçek gönderici alan
   adını doğruladıktan sonra `MAIL_API_KEY`, `MAIL_FROM`, `ADMIN_EMAILS` ayarla.
   Anahtarları sohbete, Git'e veya istemciye koyma.
5. `npm run production:check` yapısal ayar kontrolüdür; gerçek DNS, TLS, mail
   teslimatı veya disk kalıcılığını doğruladığı anlamına gelmez.
6. `docker compose config --quiet`, ardından `docker compose up -d --build`.
   Bu komutlar gerçek sunucuda uygulamayı yayınlar; yerel hazırlık sırasında
   henüz çalıştırılmamıştır.
7. Gerçek HTTPS adresinde `/ready`, giriş/kayıt, doğrulama maili, tek kullanımlık
   şifre sıfırlama, grup daveti ve fotoğraf yükleme/indirmeyi doğrula.
8. Konteyneri yeniden oluşturup verilerin korunduğunu doğrula. `docker compose
   down -v` çalıştırma: kalıcı diskleri siler.

Ağ alt ağı `172.30.40.0/24` sunucunun başka ağıyla çakışırsa Compose ağı ve
`TRUST_PROXY_CIDRS` birlikte değiştirilmelidir. Başlıkları herkesten kabul eden
`trust proxy=true` kullanılmaz. Caddy ve uygulama aynı ana kaynaktan sunulur.

## Yedek, geri dönüş ve izleme

- `docker compose exec app node --import tsx scripts/backup.ts` elle yedek alır.
  Zamanlanmış yedek varsayılan 24 saattir; ilk yayından hemen sonra ayrıca elle
  yedek alınmalıdır. 24 saatlik aralık, 24 saate kadar veri kaybını göze almak demektir.
- Yedek veritabanı ve fotoğrafları birlikte içerir; kontrol tamamlanmadan `.pending`
  klasörü tamamlanmış yedek sayılmaz.
- Varsayılan saklama 30 gündür; en son iki kopya yaşından bağımsız korunur.
  Saklama temizliği başarılı yeni yedek sonrasında yapılır.
- `BACKUP_MIRROR_DIR` isteğe bağlı, birincil yedek dizini dışındaki ikinci hedeftir.
  Hedefe kopyalama ve bütünlük kontrolü de yapılır. Bu ayar tek başına bulut
  hesabı açmaz, şifreleme yapmaz veya hedefi sunucu dışına taşımaz.
  Harici disk/depolama ayrıca bağlanmalıdır. Compose'a uygun ek volume ekle.
- İkinci hedefte başarısızlık varsa `backup_failed` kaydı üretilir. Uzak hedefin
  bağımsızlığı, şifrelenmesi ve erişim yetkileri gerçek kurulumda doğrulanmalı.
- Geri yükleme önce ayrı test ortamında denenir. Eski yedekler silinmiş hesap ve
  fotoğrafları içerebilir. Geri yüklemeden önce güncel `account_deletions` listesini
  güvenli ayrı kopyadan koru ve silme işlemlerini yeniden uygula. Eski yedeği
  doğrudan herkese açma. Güncel silme listesini `npm run privacy:ledger -- /yeni/deletions.json`
  ile çıkar; eski snapshotlardan ayrı ve güvenli sakla. `npm run backup:restore --
  /snapshot /yeni-hedef /guncel-deletions.json` yalnızca yeni bir klasöre geri yükler,
  silmeleri yeniden uygular ve eski oturum/kurtarma bağlantılarını kapatır.
  Başka veritabanına ait listeyi veya mevcut hedef klasörünü kabul etmez.
  Araç veritabanı kimliği içeren yeni snapshotlar içindir; güncellemeden önceki
  snapshotlar için ayrıca uyarlama gerekir. En güncel silme listesinin bağımsız
  kopyasını tutmak hâlâ işletmecinin sorumluluğudur.
- `/ready` için dışarıdan kesinti kontrolü, disk doluluğu, yedek yaşı,
  `job_failed`, `job_claim_failed`, `server_error`
  ve `request_failed` için uyarı yönlendirmesi kurulmalı. Şu an dışarıya alarm
  gönderen bir hesap bağlı değildir.
- Her istekte `X-Request-ID` üretilir; 5xx kayıtlarında kimliği bulunur.
  Günlüklere şifre, gövde, çerez ve URL sorgusu yazılmaz.
- Dağıtımdan önce yedek al ve önceki sürüm görüntüsünü sakla. Şema uyumluluğu
  doğrulanmadan yalnızca eski kod görüntüsüne dönmek güvenli geri dönüş sayılmaz.

## Kullanıcı verisi

Profil → Hesap ve güvenlik → Verilerim ve hesap silme:

- Veri indirme ve silme, mevcut şifrenin tekrar girilmesini ister. Şifre form
  taslağına veya tekrar deneme kuyruğuna yazılmaz. Bu yollar hesap başına
  15 dakikada 10 denemeyle sınırlıdır.
- JSON dışa aktarma yalnızca hesabın kayıtlarını içerir. Fotoğraflar dosyaya
  gömülmez; oturum açıkken ayrı indirme bağlantıları gösterilir.
- Silme kişisel belgeleri ve aktif kimliği kaldırır, fotoğrafları erişilemez
  yapar ve dosyaları temizler; başarısız dosya temizliği başlangıçta yinelenir.
  Mesaj içeriği kaldırılır; ortak geçmişin kimliksiz ilişkileri korunur.
- Ortak grupta sahiplik kalan ilk üyeye devredilir; aktif plan yeniden kontrol
  için açılır. Diğer üyelerin kendi yazıları/kopyaları silinmez.
- Eski işlem yanıtları silinmiş içeriği tekrar sunmasın diye işlem makbuzlarının
  gövdeleri iptal edilir; istek parmak izleri tutulur. Eski istek 410 alır,
  aynı değişiklik ikinci kez uygulanmaz.
- Kimliksiz kullanıcı satırı ve silme kaydı ilişki bütünlüğü için tutulur.
  Bu davranış tam bir hukuki uyumluluk onayı değildir.
- İşletim temizliği: hatalar 30 gün; bildirimler 180 gün; tamamlanmış/sona ermiş
  mail kayıtları 30 gün; işlem yanıt gövdeleri 90 gün. Süresi dolan oturum ve
  tokenler temizlenir. İşlem parmak izleri yinelenmeyi önlemek için korunur.

## Genel yayından önce açık işler

- [ ] Alan adı, sunucu, HTTPS ve gerçek e-posta teslimatını doğrulamak.
- [ ] Bağımsız, erişimi kısıtlı ve şifreli harici yedek hedefini bağlamak.
- [x] Silme listesini yeniden uygulayan, ayrı klasöre geri yükleme aracı ve izolasyon testi.
- [ ] Güncel silme listesini bağımsız hedefte düzenli korumak.
- [ ] Gerçek geri yükleme ve sürüm geri dönüş provası.
- [ ] Dış kesinti/operasyon uyarılarının sahibini ve kanalını belirlemek.
- [ ] İşletmeci bilgileri, destek adresi, hedef pazar ve yaş kapsamını belirlemek;
      gizlilik/kullanım metinlerini gerçek veri akışına göre inceletmek.
- [ ] Harita sağlayıcısının yayın hacmi ve kullanım koşullarını doğrulamak.
- [ ] Üretim altyapısında yük testi ve Safari/Android/iOS kontrolü.
- [ ] Tüm eski şema geçişlerini sürümlü migration düzenine taşımak.

Bu liste kapanmadan genel yayına hazır denmez. Kapalı beta aynı üretim veri
korumalarını kullanmalı; test verileri gerçek kullanıcı verileriyle karıştırılmamalı.


## Eğlenceli arayüz ve Vibe zarı

Alt gezinme yalnızca simge gösterir; butonların erişilebilir adları ve aktif
sekme bilgisi korunur. Ana ekrandaki Vibe zarı mevcut etkinlik kataloğundan,
seçilen iç/dış mekân moduna uygun bir fikir getirir. Bunu yapacağım düğmesi
kişisel planı sunucuya kaydeder. Öneri almak planı otomatik kaydetmez.
Hareket azaltma tercihi zar animasyonunda da uygulanır.

## Sohbet, ayarlar ve plan yeri

Üstteki Ayarlar simgesi hesap, güvenlik, veri araçları, engellenenler ve şehir
tercihini açar. Profil kimlik ve kaydedilen içeriklere odaklanır. Ana ekranda grup
listesi önerilerin üstündedir. Grup başlığı ve plan kartı kompakt tutulur.
Grup bilgileri içindeki sessize alma yalnızca bu kullanıcının gelecekteki grup
bildirimlerini durdurur; sohbeti ve okunmamış mesajlarını silmez.
Fotoğraf yüklemede yakınlaştırma ve yatay/dikey kadraj önizlemesi vardır.
Plan panelinden bağımsız buluşma yeri seçilebilir. Kesin planın yeri değiştiğinde
sürüm ve katılım yanıtları yenilenir; sohbet ve bildirimde eski/yeni yer özeti yer alır.
Yeniden açılıp kesinleştirilen planda saat ve etkinlik değişiklikleri de özetlenir.
Anı ekranındaki skor/MVP/buluşma özeti ve özet kopyalama kaldırılmıştır; eski kayıt
verileri silinmez, fotoğraf albümleri ve paylaşım akışı korunur.
