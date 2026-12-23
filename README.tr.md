<h1 align="center">VibeCheck</h1>

<p align="center">
  <b>"Ee, ne yapıyoruz?" sohbetini bitirir.</b><br>
  Yapacak bir şey bul, arkadaşlarınla oyla, herkese uyan bir saatte buluş.
</p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

<p align="center"><img src="docs/images/hero.jpg" width="850" alt="Üç VibeCheck ekranı: sohbetler, etkinlik kartı ve kesinleşen grup planı"></p>

<p align="center"><sub>Ekran görüntülerindeki kişiler ve gruplar uydurmadır.</sub></p>

## Nasıl çalışır?

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/step-1.jpg" alt="Fotoğraflı etkinlik kartı, geç ve beğen düğmeleri"></td>
    <td width="33%" valign="top"><img src="docs/images/step-2.jpg" alt="İki etkinlik fikri olan grup oylaması"></td>
    <td width="33%" valign="top"><img src="docs/images/step-3.jpg" alt="Tarihi, saati ve yeri belli olan plan"></td>
  </tr>
  <tr>
    <td valign="top"><b>1. Kaydır</b><br>Kimlerin geleceğini, nasıl bir ortam istediğini ve bütçeni seç. Beğendiğin fikirleri sağa, diğerlerini sola kaydır.</td>
    <td valign="top"><b>2. Oyla</b><br>Grup sohbetinde fikirleri ekleyin. Herkes favorisini ve boş olduğu saatleri seçsin.</td>
    <td valign="top"><b>3. Buluş</b><br>Uygulama en çok oy alan fikri ve herkese uyan en erken saati seçer.</td>
  </tr>
</table>

**Arkadaşlarının oy vermek için hesap açması gerekmez.** Bağlantıyı paylaş, onlar da kendilerine uyan fikirleri ve günleri seçsin.

## Başka neler var?

- **Seni tanıyan öneriler:** Kaydırdıkça fikirler zevkine yaklaşır. Mevsim, saat ve hava durumu da hesaba katılır.
- **Canın ne istiyor?** Ana ekrana yaz ("deniz havası" gibi), dört uygun aktivite çıksın. Sunucudaki aynı model okur; "evde", "dışarıda" ve "param yok" süzgeç olarak çalışır.
- **Sohbet:** Grup sohbetleri ve arkadaşlar arasında özel mesajlar.
- **Etkinlikler ve çağrılar:** Etkinlik yayımla ya da "Kim gelir?" diye sor.
- **Anılar:** Tamamlanan planların fotoğraflarını albümde sakla.
- **Gizlilik:** Paylaşımlarını kimin göreceğini seç, kişileri engelle veya şikâyet et, verilerini indir ya da hesabını sil.

## Bilgisayarında dene

[Git](https://git-scm.com/downloads) ve [Node.js](https://nodejs.org) 22.12 veya üstü gerekir (24 önerilir). API anahtarı gerekmez.

```sh
git clone https://github.com/ygtknglc/vibecheck.git
cd vibecheck
npm ci
cp .env.example .env.local
npm run dev
```

http://localhost:3000 adresini aç ve hesap oluştur. Hesabın yalnızca bilgisayarındaki veritabanında saklanır.

Daha iyi öneriler için dil modelini bir kez indir (yaklaşık 135 MB). Model olmadan da uygulama çalışır.

```sh
npm run model:download
```

---

## Teknik ayrıntılar

**Teknolojiler:** TypeScript, React 19, Express 4, SQLite, Transformers.js. Model, Python ve PyTorch ile fine-tune edilir.

### Öneri modeli

Fikirler bir cümle embedding modeliyle sıralanır. Bu model metni sayılara çevirir, anlamı benzeyen metinler birbirine yakın düşer. VibeCheck, [`multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small) modelini 212 etkinliğinin Türkçe ve İngilizce açıklamalarıyla fine-tune eder ve kendi sunucusunda çalıştırır.

| Model | Recall@5 | MRR@10 |
|---|---|---|
| Temel model | %53,7 | 0,517 |
| Fine-tune edilmiş | **%64,6** | **0,565** |
| Fine-tune edilmiş, 8-bit (sunucunun yüklediği hali) | %63,9 | 0,558 |

Ölçüm, ifade biçimi eğitimde görülmemiş 848 sorguyla yapıldı. Recall@5, doğru bir etkinliğin ilk beş sonuçta ne sıklıkla çıktığını gösterir.

Son sıralamada modelin puanı; hava durumu, yakındaki yerler ve diğer kullanıcıların seçimleriyle birleşir. Fine-tune edilmiş ağırlıklar henüz yayımlanmadı, bu yüzden `model:download` temel modeli indirir. Fine-tune edilmiş modeli kendin üretmek için: [`training/README.md`](training/README.md).

### Mimari

```mermaid
flowchart LR
    UI["React uygulaması"] -->|"HTTP ve canlı güncelleme"| API["Express sunucusu"]
    API --> DB[("SQLite")]
    API --> Rank["Fikir sıralama"]
    Rank --> Model["Embedding modeli<br>yerel çalışır"]
    API --> Ext["OpenStreetMap servisleri<br>ve Open-Meteo"]
```

### Veri ve gizlilik

- Öneri modeli sunucuda çalışır, bu yüzden kaydırmaların dış bir yapay zekâ servisine gönderilmez.
- Yer araması, harita görselleri ve hava durumu dış servislerden gelir (Photon, Overpass, OpenStreetMap, Open-Meteo). Bu servisler arama metnini veya bölgeyi alır.
- Şifreler scrypt ile tuzlanarak saklanır. Oturum çerezleri `HttpOnly` ve `SameSite=Strict` olarak ayarlanır.

### Kontroller

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

### Sınırlar

- Kendi bilgisayarında çalıştırmak için yapıldı. İnternette yayında olan bir sürümü yok.
- Bildirimler yalnızca uygulama içinde görünür, telefona bildirim gitmez.
- Sunucu bağlantısı gerekir, çevrimdışı açılmaz.

### Diğer belgeler

- [Ayrıntılı kılavuz](docs/guide.tr.md): bütün özellikler, kurallar ve ayarlar
- [Yayına hazırlık](docs/production-readiness.md) ve [sunucu işletimi](docs/backend-operations.md)

## Lisans

[MIT](LICENSE). Harita verisi © OpenStreetMap katkıcıları, mekân listesi Wikidata (CC0). [Etkinlik fotoğraflarının kaynakları](public/ideas/CREDITS.md).
