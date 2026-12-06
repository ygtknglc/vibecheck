# Backend sağlamlaştırma — 21 Ekim 2026

## Değişen davranış

- SQLite WAL, FULL synchronous ve 5 saniye busy timeout kullanır. İşlem kimliği
  ile yapılan değişiklikler ve tekrar yanıtı tek immediate transaction içinde
  kaydedilir. Kaybolan HTTP yanıtı aynı kimlikle yeniden istenebilir.
- Grup planı karar mantığı `server/planningEngine.ts`, veri tipleri
  `server/groupState.ts` içinde ayrıldı. HTTP yetkileri ve atomik kayıt
  `server/groups.ts` içinde kalır. Büyük modülün tamamı yeniden yazılmadı.
- `/api/live`, oturum çereziyle açılan SSE bağlantısıdır. Mesaj/plan/arkadaşlık
  değişiklikleri yalnızca ilgili kullanıcıların sürümünü artırır. İçerik
  taşınmaz; istemci mevcut yetkili API üzerinden tekrar okur. Trigger kayıtları
  rollback edilirse bildirim de oluşmaz. Oturum iptalinde bağlantı kapanır.
  Yeniden bağlantı ve sekmeye dönüşte güncel görüntü alınır. Grup ve özel
  mesajlarda 30 saniyelik yedek kontrol korunur. Bu altyapı mobil push değildir.
- `background_jobs`, sonraki çalışma, sahiplik süresi, son başarı ve hata
  sınıfını tutar. Aynı iş eşzamanlı sahiplenilemez; çöken sürecin işi en geç
  2 dakikalık sahiplik süresinden sonra tekrar alınır. Hatalar artan aralıkla
  yeniden denenir. Planlar, mail kuyruğu, hatırlatmalar, yedekler ve temizlik
  bu düzeni kullanır. Sunucu kapalıyken kod çalışmaz; açılınca kaçırılan işler
  veritabanından devam eder. Süresi tümüyle geçmiş etkinliğe hatırlatma atılmaz.
- E-posta teslimat kimliği sabittir. Altı başarısız denemeden sonra kayıt
  `failed` olur ve işletim ekranında görünür. Eski bağlantılar yerine yeni
  bağlantı istenmelidir. Sağlayıcının idempotency saklama süresi dışında mutlak
  tek teslim garantisi yoktur.
- Yedek işi SQLite/fotoğraf bütünlüğünü kontrol eder; ardından ayrı geçici
  klasörde güncel hesap silme defteriyle gerçek geri yükleme provası yapar.
  Canlı veritabanı bu provada değiştirilmez. Doğrulanmış mevcut yedekler korunur.

## İşletim ekranı

Doğrulanmış ve `ADMIN_EMAILS` içinde bulunan hesapla Ayarlar → Hesap ve
 güvenlik → Sistem durumu: işlerin son başarısı, gecikmesi, e-posta kuyruğu ve
son 24 saatin hata sayısı. `/api/operations` aynı korumalı veriyi sunar.
Normal kullanıcılar bu API'yi okuyamaz. Ekran sunucu kapalıyken uyarı gönderemez;
canlı ortamda `/ready` için bağımsız bir uptime kontrolü ayrıca kurulmalıdır.

## Gerçek yayın için kalan dış kaynaklar

Sunucu, alan adı, doğrulanmış e-posta göndericisi ve ayrı uzak depolama hesabı
henüz verilmedi. Gerçek yayın veya ücretli kaynak oluşturma yapılmadı.
Docker/Caddy kurulumu `compose.yaml` içinde hazır; yalnızca proxy 80/443 açar.
`deploy/production.env.example` → `.env.production`, izin `600`.

1. DNS'i sunucuya yönlendir; APP_DOMAIN, HTTPS APP_URL, mail ve yönetici
   e-postasını doldur. Resend gönderici alanını kendi hesabında doğrula.
2. Ayrı özel bir depolama kovası/repository oluştur. `RESTIC_REPOSITORY`, güçlü
   `RESTIC_PASSWORD` ve sağlayıcı kimlik bilgilerini sunucuda gir. Parolayı ayrı
   bir parola kasasında sakla; kaybı yedeklerin kurtarılamaması demektir.
3. `npm run production:check` yapısal kontroldür. Sunucuda
   `docker compose config --quiet` ile Compose dosyasını da doğrula.
4. İlk uzak repository için, uygulamayı yayınlamadan:
   `docker compose build app`
   `docker compose run --rm --no-deps app npm run backup:remote -- init`
   Bu komut uzak repository oluşturur; mevcut repository için çalıştırma.
5. `docker compose up -d`. Caddy DNS doğruysa HTTPS sertifikasını alır.
6. `docker compose exec app npm run backup` yerel ve şifreli uzak yedeği alıp
   yerel geri yükleme provası yapar. `docker compose exec app npm run
   backup:remote -- check` uzak repository'nin yapısını ve verinin %10'unu
   kontrol eder. Bu kontrol uzak tam geri yükleme provasının yerine geçmez.
7. Gerçek mail teslimatı, HTTPS oturumları, SSE'nin proxy üzerinden kesilmemesi,
   fotoğraf kalıcılığı ve dışarıdan `/ready` izlemesini doğrula.

Uzak yedek kapalıyken PUBLIC_DEPLOYMENT açılmaz. Yerel geliştirme dış servis
olmadan çalışır. Restic runtime imajında bulunur. Otomatik uzak silme/retention
uygulanmaz; saklama politikasını ve maliyeti depolama hesabında belirle.
Yerel `BACKUP_MIRROR_DIR` tek başına farklı sunucuda yedek bulunduğunu kanıtlamaz.

## Felaket kurtarma

Uzak repository'yi ayrı ve boş bir klasöre `restic restore` ile geri al.
Snapshot klasörünü bulup `npm run backup:verify -- /snapshot` çalıştır.
En güncel hesap silme defterini eski yedekten ayrı sakla:
`npm run privacy:ledger -- /secure/latest-deletions.json`.
Defter hassas hesap kimlikleri içerir; erişimini kısıtla ve ayrı uzak güvenli
konuma aktar. Eski snapshot'ın defteri, sonradan silinen hesapları bilemez.

`npm run backup:restore -- /snapshot /new-empty-destination /secure/latest-deletions.json`
ile ayrı hedefe geri yükle. Canlı DB üstüne yazılmaz; eski oturumlar ve parola
sıfırlama bağlantıları temizlenir. Yeni hedefin verisini kontrol ettikten sonra
uygulamayı durdurup DB_PATH/MEDIA_DIR'yi hedefe geçir ve tekrar başlat.
Bu son geçiş gerçek sunucuda yapılmalı; bu çalışma sırasında yapılmadı.

## Sınırlar

Desteklenen yayın şekli tek uygulama instance'ı ve yerel kalıcı SQLite diskidir.
Lease mekanizması işlemlerin iki kez etkili olmasını tek başına engellemez;
her iş kendi idempotency kuralını kullanır. SQLite'ı NFS üzerinde paylaşma.
Çok sunuculu yatay ölçek, mobil push, bağımsız dış alarm hizmeti ve gerçek
sağlayıcı uçtan uca denemeleri bu yerel hazırlığın parçası değildir.

## Mekân listesi

`server/engine/data/venues.json`, İstanbul ve büyük şehirlerdeki müze, tarihî yer, kütüphane, tiyatro, hamam,
iskele ve benzeri yerleri ile konum seçicideki her semt/şehrin merkezini içerir. Kaynak Wikidata'dır (CC0).
Öneriler önce bu listeye bakar; harita servisi yalnızca eksikleri doldurur, servis kapalıyken de mekân önerilir.
Yenilemek için `npm run venues:build` çalıştır. Betik Wikidata'ya tek tek, yavaş soru sorar ve `Retry-After`
süresini bekler; her tür bittikçe dosyayı yazar, yarıda kesilse de kullanılabilir bir liste kalır.
Kafe ve restoran bu listede yoktur, onlar eskisi gibi harita servisinden gelir.
Konum izni yalnızca "Konumumu kullan" düğmesine basıldığında istenir; koordinat bu sunucuda en yakın
semde çevrilir ve saklanmaz. Hava durumu için yalnızca semt merkezinin yuvarlanmış koordinatı Open-Meteo'ya gider.
