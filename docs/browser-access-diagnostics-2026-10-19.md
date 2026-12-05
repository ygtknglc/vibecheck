# Tarayıcı erişimi tanı kaydı

Tarih: 19 Ekim 2026 (Europe/Istanbul)

## Doğrulananlar

- Kurulu masaüstü uygulaması: 26.1013.40934, derleme 20770, prod kanalı.
- Uygulamanın yerleşik güncelleme denetimi: up_to_date.
- Kullanıcının paylaştığı ayar görüntüsünde http://localhost:3000 için Browsing: Always allow.
- Kullanıcı yapılandırmasında browser_use.origins."http://localhost:3000".access = "allow".
- Yerel uygulama, sunucu yeniden başlatıldıktan sonra kullanıcı tarafından açılabiliyor.
- Tarayıcı aracının son içerik okuma denemesi, kayıtlı izin veya yönetilen politika gerekçesiyle reddedildi.
- Bir önceki denemede hata sayfası sekmesi ve VibeCheck sekmesi aynı localhost adresiyle listelendi. VibeCheck sekmesi kimliğiyle seçildiğinde de izin reddi sürdü.

## Belirlenemeyenler

- Reddin hangi kayıt veya politika katmanından geldiği mevcut uygulama günlüklerinden belirlenemedi.
- İzin önbelleği veya masaüstü uygulaması ile araç arasındaki eşitleme sorunu olasılık; doğrulanmış kök neden değil.
- Daha önce kullanılan Cloudflare WARP ile izin reddi arasında ilişki kanıtlanmadı.
- Günlüklerdeki konum izni hatalarının tarayıcı köken izniyle ilişkisi gösterilemedi.

## Güvenli sonraki deneme

Kullanıcı, yerleşik Browser > Website permissions ekranında yalnızca http://localhost:3000 kaydının Browsing seçimini Always ask yapabilir. Ardından aynı tarayıcı aracı üzerinden bir erişim isteği denenip normal izin istemi çıkıp çıkmadığı kontrol edilir. İstem çıkarsa kullanıcı localhost erişimini onaylar. İstem çıkmadan aynı ret sürerse bu tanı kaydı ürün desteğine iletilebilir; teknik günlüklerin tamamı kullanıcı incelemeden paylaşılmamalıdır.

Bu araştırmada güvenlik kuralları, ağ ayarları, kullanıcı yapılandırması veya tarayıcı verileri değiştirilmedi. Güvenlik denetimini atlamak için alternatif erişim yöntemi kullanılmadı. Sorun henüz giderilmiş değildir.

Resmî kaynak: https://learn.chatgpt.com/docs/browser
