export type Team = 'solo' | 'duo' | 'lovers' | 'group';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export type DayPart = 'morning' | 'noon' | 'evening' | 'night';
export type Category = 'spor' | 'doga' | 'sanat' | 'yemek' | 'oyun' | 'kultur' | 'eglence' | 'rahat' | 'kesif' | 'ogrenme';
export type Activity = {
  id: string; title: string; description: string; environment: 'Indoor' | 'Outdoor' | 'Any'; teams: Team[];
  min: number; max: number; minutes: number; budget: 1 | 2 | 3; category: Category;
  seasons?: Season[]; times?: DayPart[]; place?: string;
};

// id|title|description|environment i/o/b|teams s(olo) d(uo) l(overs) g(roup)|min|max|minutes|budget 1-3|category|seasons w/p/s/a|times m/n/e/g|place
const rows = `
walk|Yeni bir sokak keşfet|Daha önce girmediğin sokaklardan yürü, hoşuna giden üç şeyi not et.|o|sdlg|1|12|45|1|kesif|||
photo-walk|Fotoğraf yürüyüşü|Bir tema seçip mahallede o temanın fotoğraflarını çekin.|o|sdlg|1|12|45|1|sanat||mne|
city-route|Semt turu ve yemek molası|Bilmediğiniz bir semti gezip sevdiğiniz bir yerde mola verin.|o|dlg|2|12|240|2|kesif||mn|
color-hunt|Renk avı|Tek bir rengin peşinden küçük bir keşfe çıkın.|o|sdg|1|12|45|1|oyun||mn|
sunset|Gün batımı molası|Batıyı gören bir noktada telefonu bırakıp güneşin inişini izleyin.|o|sdlg|1|12|45|1|doga||e|viewpoint
sketch-walk|Manzara eskizi|Yürürken durup beş dakikalık hızlı eskizler çizin.|o|sdl|1|12|45|1|sanat|psa|mn|
breakfast|Açık havada kahvaltı|Evden ya da fırından aldıklarınızla parkta kahvaltı edin.|o|sdlg|1|12|45|1|yemek|psa|m|park
picnic|Küçük bir piknik|Herkes bir şey getirsin, parkta örtü serip oturun.|o|sdlg|1|12|90|2|yemek|psa|n|park
book-park|Parkta kitap molası|Bir bankta ya da çimde yarım saat yalnız okuyun, sonra bir cümle paylaşın.|o|sdl|1|8|45|1|rahat|psa|mn|park
park-walk|Parkta uzun yürüyüş|En yakın büyük parkta bir tur atıp temiz hava alın.|o|sdlg|1|12|60|1|doga|||park
coast-walk|Sahil yürüyüşü|Deniz ya da göl kıyısında acelesiz yürüyün.|o|sdlg|1|12|75|1|doga|||beach
beach-day|Plaj günü|Havlunuzu alıp günün birkaç saatini kumda ve suda geçirin.|o|sdlg|1|20|240|1|doga|s|mn|beach
sea-swim|Yüzme molası|Güvenli, izin verilen bir kıyıda kısa bir yüzme yapın.|o|sdg|1|12|90|1|spor|s|mn|beach
hike|Doğa yürüyüşü|İşaretli bir parkurda birkaç saatlik yürüyüşe çıkın.|o|sdlg|1|15|240|1|spor|psa|mn|
forest|Orman havası|Ağaçlık bir alanda yürüyüp sessizliği dinleyin.|o|sdl|1|8|120|1|doga||mn|
cycling|Bisiklet turu|Bisiklet yolunda ya da sahilde pedal çevirin.|o|sdlg|1|10|90|2|spor|psa||
skating|Paten denemesi|Düz bir zeminde paten ya da kaykay deneyin.|o|sdg|1|8|60|2|spor|psa||park
running|Birlikte koşu|Konuşabileceğiniz tempoda kısa bir koşu yapın.|o|sdg|1|15|40|1|spor||me|park
outdoor-gym|Parkta egzersiz|Açık hava spor aletlerinde kısa bir devre kurun.|o|sdg|1|8|40|1|spor|psa||park
yoga-park|Çimde esneme|Parkta bir matla yirmi dakikalık esneme ya da yoga yapın.|o|sdlg|1|15|40|1|rahat|psa|m|park
frisbee|Frizbi maçı|Geniş bir çimde frizbi atın, küçük bir oyun kurun.|o|dlg|2|14|60|1|oyun|psa|n|park
badminton|Badminton|İki raket bir top: rüzgârsız bir köşede oynayın.|o|dlg|2|8|60|1|spor|psa||park
volleyball|Plaj ya da çim voleybolu|Ağ olsun olmasın iki takım kurup oynayın.|o|g|4|16|90|1|spor|psa|ne|
football|Halı saha maçı|Sahayı ayırtıp iki takım olarak maç yapın.|o|g|8|22|75|2|spor|||pitch
basketball|Sokak basketbolu|Açık bir potada yarı saha maçı ya da şut yarışı yapın.|o|sdg|1|10|60|1|spor|psa||
table-tennis-park|Açık hava masa tenisi|Parktaki masada raketleri alıp kısa setler oynayın.|o|dlg|2|8|45|1|oyun|psa||park
dodgeball|Yakar top|Çocukluk oyununu geri getirin: iki takım, bir top.|o|g|6|24|60|1|oyun|psa|ne|park
treasure-hunt|Mahallede hazine avı|Birbirinize ipuçları hazırlayıp sırayla çözün.|o|dlg|2|20|120|1|oyun|psa|ne|
orienteering|Haritayla hedef bulma|Haritadan üç nokta seçip navigasyonsuz bulmaya çalışın.|o|sdg|1|12|90|1|kesif|||
random-bus|Rastgele durak|Bir hatta binip zar kaç gösterirse o kadar durak sonra inin ve gezin.|o|sdlg|1|8|150|1|kesif||mn|
ferry|Vapur turu|Kısa bir vapur yolculuğu yapıp güvertede çay için.|o|sdlg|1|15|90|1|kesif|||pier
viewpoint|Manzara noktası|Şehre yukarıdan bakılan bir seyir noktasına çıkın.|o|sdlg|1|12|75|1|kesif|||viewpoint
night-view|Gece manzarası|Güvenli ve aydınlık bir seyir noktasından şehir ışıklarını izleyin.|o|dlg|2|10|60|1|doga||g|viewpoint
stargazing|Yıldız izleme|Işıktan uzak, güvenli bir yerde gökyüzüne bakıp takımyıldız arayın.|o|sdlg|1|10|90|1|doga||g|
birdwatching|Kuş gözlemi|Parkta ya da kıyıda gördüğünüz kuş türlerini sayın.|o|sdl|1|6|60|1|ogrenme||m|park
plant-walk|Bitki tanıma turu|Gördüğünüz ağaç ve çiçeklerin adını öğrenin.|o|sdl|1|8|60|1|ogrenme|ps|mn|park
historic-walk|Tarihi yapı turu|Yakındaki tarihi yapıları gezip hikâyelerini okuyun.|o|sdlg|1|15|120|1|kultur||mn|historic
architecture|Mimari avı|En ilginç kapı, pencere ve cepheleri bulup fotoğraflayın.|o|sdl|1|8|90|1|kultur||mn|historic
street-art|Sokak sanatı turu|Duvar resimlerinin izini sürüp favorinizi seçin.|o|sdg|1|10|90|1|sanat||n|
flea-market|Pazar ve bit pazarı|Tezgâhları gezip küçük bir bütçeyle en ilginç şeyi bulun.|o|sdlg|1|8|90|1|kesif||mn|market
street-food|Sokak lezzeti turu|Üç farklı tezgâhtan küçük porsiyonlar tadın.|o|sdlg|1|8|90|2|yemek||ne|market
ice-cream|Dondurma yürüyüşü|Dondurmanızı alıp uzun yoldan dönün.|o|sdlg|1|10|45|1|yemek|ps|ne|
tea-garden|Çay bahçesi|Açık havada çay söyleyip uzun uzun oturun.|o|sdlg|1|10|75|1|rahat|psa||cafe
bbq|Mangal günü|İzin verilen bir piknik alanında mangal yakın.|o|g|3|25|240|2|yemek|psa|n|
camping|Bir gece kamp|İzinli bir kamp alanında çadır kurup bir gece kalın.|o|dlg|2|12|1200|3|doga|ps||
boat|Tekne turu|Günlük bir tekne turuna katılıp koyları görün.|o|sdlg|1|20|360|3|kesif|s|mn|
canoe|Kano ya da kürek|Kiralama yapan bir noktada kısa bir kürek turu deneyin.|o|dlg|2|10|90|3|spor|s|mn|
horse|At binme denemesi|Bir binicilik tesisinde eğitmenli kısa bir tur yapın.|o|sdl|1|6|60|3|spor|psa|mn|
paintball|Paintball|Ekipman veren bir sahada takımlar halinde oynayın.|o|g|6|24|150|3|eglence|psa|n|
theme-park|Lunapark günü|Oyuncaklara binip pamuk şeker alın.|o|dlg|2|20|240|3|eglence|psa||theme
mini-golf|Mini golf|Parkurda sayı tutup küçük bir iddiaya girin.|o|dlg|2|8|75|2|oyun|psa||golf
zoo|Hayvanları gözlem günü|Hayvan parkını gezip en şaşırtıcı bilgiyi paylaşın.|o|sdlg|1|15|180|2|ogrenme|psa|mn|zoo
outdoor-cinema|Açık hava sineması|Yazlık bir gösterimi yakalayın.|o|dlg|2|12|150|2|kultur|s|eg|
open-concert|Açık hava konseri|Ücretsiz bir festival ya da konser programı bulun.|o|sdlg|1|20|150|1|eglence|s|eg|
volunteer-clean|Kıyı ya da park temizliği|Eldiven ve torbayla bir saatlik temizlik yapın.|o|sdg|1|30|60|1|ogrenme|psa|mn|park
animal-feed|Sokak hayvanlarına mama turu|Mama ve su alıp mahallede güvenli noktalara bırakın.|o|sdlg|1|8|60|1|kesif|||
snow|Kar günü|Kar yağdıysa kartopu ve kardan adam zamanı.|o|dlg|2|20|90|1|eglence|w||
skiing|Kayak ya da kızak|Yakın bir kayak merkezine günübirlik gidin.|o|sdlg|1|12|420|3|spor|w|mn|
winter-chestnut|Kestane yürüyüşü|Sıcak kestane alıp ışıklı bir caddede yürüyün.|o|sdlg|1|8|60|1|yemek|wa|e|
autumn-leaves|Sonbahar yapraklarında yürüyüş|Renk değiştiren ağaçların altında yürüyüp en güzel yaprağı seçin.|o|sdl|1|8|60|1|doga|a|n|park
spring-bloom|Çiçek açmış park turu|Çiçek zamanı bir parkı ya da koruyu gezin.|o|sdlg|1|12|75|1|doga|p|mn|park
sunrise|Gün doğumunu yakala|Erken kalkıp güneşin doğuşunu izleyin, sonra sıcak bir şey için.|o|sdl|1|6|75|1|doga||m|viewpoint
love-letter-bench|Bankta mektup|Yan yana oturup birbirinize kısa birer not yazın ve okuyun.|o|l|2|2|45|1|rahat|||park
first-date-route|İlk buluşmayı canlandırın|İlk gittiğiniz rotayı yeniden yürüyüp o günü anlatın.|o|l|2|2|90|1|kesif|||
cook|Birlikte yeni bir tarif|Daha önce yapmadığınız bir tarif deneyin.|i|sdlg|1|6|60|2|yemek|||
board-game|Masa oyunu akşamı|Evde ya da oyun kafede bir masa oyunu açın.|i|dlg|2|8|90|1|oyun||eg|
game-marathon|Uzun masa oyunu buluşması|Üç farklı oyunla küçük bir turnuva yapın.|i|g|2|12|180|1|oyun||eg|
music|Birbirine müzik öner|Sırayla birer şarkı açıp neden seçtiğinizi anlatın.|i|dlg|2|8|45|1|rahat||eg|
film|Kısa film ve sohbet|Birkaç kısa film izleyip puanlayın.|i|sdlg|1|8|60|1|kultur||eg|
playlist|Bir güne film müziği|Gününüz bir film olsaydı çalacak listeyi hazırlayın.|i|sdl|1|12|45|1|sanat|||
origami|Kâğıttan küçük dünyalar|Birkaç origami modeli katlayın.|i|sdlg|1|12|45|1|sanat|||
taste-test|Kör tadım meydan okuması|Gözler kapalı tadıp ne olduğunu tahmin edin.|i|dlg|1|12|45|1|oyun|||
collage|Hayal panosu yap|Eski dergilerden bir yıllık hayal panosu hazırlayın.|i|sdlg|1|12|45|1|sanat|||
art-date|Birlikte seramik atölyesi|Bir atölyede çamurdan kendi parçanızı yapın.|i|sdlg|1|12|180|3|sanat|||
dinner|Birlikte akşam yemeği|Güzel bir sofrada acelesiz bir akşam yemeği yiyin.|i|dlg|2|12|120|3|yemek||e|restaurant
coffee-chat|Kahve ve uzun sohbet|Sakin bir kafede telefonsuz bir saat geçirin.|b|sdlg|1|8|60|2|rahat|||cafe
drawing|Çizim molası|Önünüzdeki bir nesneyi ya da manzarayı çizin.|b|sdlg|1|12|30|1|sanat|||
journal|Günlük yazma saati|Bir içecek hazırlayıp aklınızdakileri sayfalara dökün.|i|s|1|1|30|1|rahat|||
read-home|Kendine okuma akşamı|Telefonu başka odaya koyup bir kitaba gömülün.|i|s|1|1|60|1|rahat||eg|
library|Kütüphane keşfi|Bir kütüphanede rastgele bir raftan kitap seçip karıştırın.|i|sdl|1|6|90|1|ogrenme||mn|library
bookshop|Kitapçıda av|Birbiriniz ya da kendiniz için bir kitap seçin.|i|sdl|1|6|60|2|kultur|||bookshop
museum|Müze gezisi|Bir müzede en çok durduğunuz eseri seçin.|i|sdlg|1|15|120|2|kultur||mn|museum
gallery|Sergi turu|Bir galeride güncel sergiyi gezip yorumlaşın.|i|sdlg|1|10|60|1|kultur||ne|gallery
theatre|Tiyatro akşamı|Sahnedeki bir oyuna bilet alın.|i|sdlg|1|12|150|3|kultur|wpa|eg|theatre
cinema|Sinemada film|Vizyondan bir film seçip büyük ekranda izleyin.|i|sdlg|1|12|140|2|eglence|||cinema
standup|Stand-up gecesi|Bir açık mikrofon ya da gösteride gülün.|i|dlg|2|10|120|2|eglence||eg|theatre
concert-hall|Canlı müzik dinletisi|Küçük bir sahnede canlı müzik dinleyin.|i|sdlg|1|12|120|3|kultur||eg|
bowling|Bowling|Salonda iki üç el atıp skor tutun.|i|dlg|2|12|90|2|oyun|||bowling
billiards|Bilardo|Bir masa kiralayıp birkaç el oynayın.|i|sdlg|1|8|75|2|oyun||eg|billiards
darts|Dart turnuvası|Dart tahtası olan bir yerde küçük bir turnuva yapın.|i|dlg|2|8|60|1|oyun||eg|
table-football|Langırt maçı|İkişerli takımlarla langırt oynayın.|i|dg|2|8|45|1|oyun|||
escape|Kaçış odası|Süre dolmadan bulmacaları çözüp odadan çıkın.|i|dlg|2|8|75|3|eglence|||escape
karaoke|Karaoke|Özel odada ya da evde sırayla şarkı söyleyin.|i|dlg|2|12|120|2|eglence||eg|karaoke
vr|Sanal gerçeklik denemesi|Bir oyun salonunda sanal gerçeklik deneyin.|i|sdg|1|8|60|3|eglence|||
arcade|Atari salonu|Jetonlu makinelerde rekor kovalayın.|i|sdlg|1|10|60|2|eglence|||
console-night|Konsol gecesi|Evde ortak oynanan bir oyun açıp turnuva yapın.|i|sdg|1|8|120|1|oyun||eg|
coop-game|İki kişilik hikâye oyunu|Birlikte ilerlenen bir video oyunu bölümü bitirin.|i|dl|2|2|120|1|oyun||eg|
puzzle|Büyük yapboz|Bin parçalık bir yapboza birlikte ya da tek başına girişin.|i|sdl|1|6|120|1|rahat|wa||
chess|Satranç akşamı|Birkaç el satranç oynayın ya da temel bir açılış öğrenin.|i|sd|1|2|60|1|ogrenme|||
tabu|Anlat bakalım oyunu|Yasak kelimeleri kullanmadan takım arkadaşınıza anlatın.|i|g|4|16|60|1|eglence||eg|
vampire|Vampir köylü|Bir anlatıcı seçip gizli roller oyunu oynayın.|i|g|6|20|75|1|oyun||eg|
silent-movie|Sessiz sinema|İki takım olup filmleri hareketlerle anlatın.|i|g|4|20|60|1|eglence||eg|
quiz|Ev yapımı bilgi yarışması|Herkes beş soru hazırlasın, puan tutun.|i|dg|2|20|75|1|ogrenme||eg|
quiz-pub|Bilgi yarışması gecesi|Soru gecesi düzenleyen bir mekânda takım kurun.|i|dg|2|8|120|2|ogrenme||eg|
potluck|Herkes bir tabak|Herkes bir yemek getirsin, ortak sofra kurun.|i|g|4|25|150|2|yemek||e|
pizza-night|Ev yapımı pizza|Hamuru açın, herkes kendi pizzasını yapsın.|i|dlg|2|8|90|2|yemek||e|
dessert-lab|Tatlı denemesi|Basit bir tatlı tarifi seçip birlikte yapın.|i|sdlg|1|6|60|1|yemek|||
world-kitchen|Bir ülke gecesi|Bir ülke seçip yemeğini, müziğini ve filmini ayarlayın.|i|dlg|2|10|180|2|yemek||e|
coffee-lab|Evde kahve deneyi|İki üç demleme yöntemi deneyip tadını karşılaştırın.|i|sdl|1|6|45|1|ogrenme||mn|
cooking-class|Mutfak atölyesi|Şefli bir derste yeni bir mutfak öğrenin.|i|sdlg|1|12|180|3|yemek|||
breakfast-out|Uzun serpme kahvaltı|Güzel bir yerde acele etmeden kahvaltı edin.|i|dlg|2|12|120|2|yemek||m|restaurant
new-cuisine|Hiç denemediğin mutfak|Daha önce yemediğiniz bir mutfaktan bir şey tadın.|i|sdlg|1|8|90|2|yemek||ne|restaurant
fine-dinner|Özel gece yemeği|Rezervasyon yapıp şık bir akşam geçirin.|i|l|2|2|150|3|yemek||e|restaurant
candle|Evde mum ışığında akşam|Işıkları kısıp birlikte hazırladığınız sofraya oturun.|i|l|2|2|120|2|rahat||e|
questions|Derin sorular|Birbirinize hiç sormadığınız on soruyu sorun.|i|dl|2|4|60|1|rahat||eg|
memory-box|Anı kutusu|Eski fotoğrafları seçip hikâyeleriyle bir kutu ya da albüm yapın.|i|sdlg|1|10|75|1|sanat|||
home-spa|Evde bakım akşamı|Maske, sıcak duş, sakin müzik: kendinize zaman ayırın.|i|sdl|1|4|75|1|rahat||eg|
hammam|Hamam ya da spa|Bir hamamda ya da spada yenilenin.|i|sdl|1|6|120|3|rahat|wpa||hamam
meditation|Sessiz yirmi dakika|Rehberli bir meditasyon açıp nefesinize odaklanın.|i|sdl|1|6|20|1|rahat|||
dance-home|Evde dans dersi|Bir video açıp yeni bir dansın temel adımlarını deneyin.|i|sdlg|1|12|45|1|spor|||
dance-class|Dans dersine katıl|Deneme dersinde salsa, tango ya da halk oyunu deneyin.|i|sdlg|1|12|90|3|spor||e|
home-workout|Evde antrenman|Yarım saatlik bir program seçip birlikte terleyin.|i|sdg|1|6|30|1|spor|||
climbing|Tırmanış salonu|Eğitmen eşliğinde duvar tırmanışı deneyin.|i|sdlg|1|8|90|3|spor|||climbing
pool|Havuzda yüzme|Kapalı bir havuzda birkaç tur atın.|i|sdg|1|10|75|2|spor|||pool
ice-skate|Buz pateni|Pistte kayın, düşen çay ısmarlasın.|i|sdlg|1|12|75|2|spor|wa||ice
indoor-football|Kapalı salon maçı|Salon kiralayıp futbol ya da voleybol oynayın.|i|g|8|20|75|2|spor|wa||
ping-pong|Masa tenisi|Bir salonda ya da evde masa tenisi oynayın.|i|dg|2|8|60|1|spor|||
fitness-class|Grup dersi dene|Pilates, spinning ya da boks gibi bir deneme dersine girin.|i|sdg|1|10|60|2|spor|||
painting|Boya gecesi|Aynı konuyu herkes kendi tuvaline boyasın.|i|sdlg|1|12|90|2|sanat||e|
portrait|Birbirinizin portresi|Kâğıttan gözünüzü ayırmadan birbirinizi çizin.|i|dlg|2|12|30|1|eglence|||
candle-making|Mum yapımı|Evde ya da atölyede kendi mumunuzu dökün.|i|sdl|1|8|90|2|sanat|wa||
knit|Örgü ve el işi|Basit bir atkı ya da bileklik yapmayı öğrenin.|i|sd|1|6|90|1|ogrenme|wa||
write-story|Ortak hikâye yaz|Sırayla birer paragraf ekleyip bir hikâye kurun.|i|dlg|2|8|45|1|sanat|||
short-video|Kısa film çek|Telefonla bir dakikalık bir film senaryolayıp çekin.|b|sdg|1|12|120|1|sanat||n|
instrument|Enstrüman denemesi|Bir video dersle yeni bir enstrümanda ilk melodinizi çalın.|i|sd|1|4|45|1|ogrenme|||
language|Yeni bir dil gecesi|Birlikte on cümle öğrenip birbirinize kullanın.|i|sdl|1|8|45|1|ogrenme|||
online-course|Bir saatlik ders|Merak ettiğiniz konuda ücretsiz bir ders izleyip not alın.|i|s|1|1|60|1|ogrenme|||
plant-care|Saksı günü|Bir bitki ekin ya da evdekilerin toprağını yenileyin.|i|sdl|1|4|60|1|doga|p||
aquarium|Akvaryum gezisi|Büyük bir akvaryumda su altını izleyin.|i|sdlg|1|15|120|3|doga|||aquarium
planetarium|Planetaryum ya da bilim merkezi|Bir bilim merkezinde deney ve gökyüzü gösterisi izleyin.|i|sdlg|1|20|150|2|ogrenme||mn|
room-reset|Odayı yeniden düzenle|Eşyaların yerini değiştirip fazlalıkları ayırın.|i|s|1|2|90|1|kesif|||
movie-marathon|Film maratonu|Bir tema seçip arka arkaya iki film izleyin.|i|sdlg|1|10|240|1|eglence|wa|eg|
blanket-fort|Battaniye kalesi|Salona kale kurup içinde atıştırmalıkla film izleyin.|i|l|2|2|150|1|eglence|wa|eg|
indoor-picnic|Evde piknik|Örtüyü salona serip atıştırmalıklarla yerde oturun.|i|dlg|2|8|75|1|yemek|wa||
volunteer-shelter|Barınakta gönüllülük|Bir hayvan barınağını arayıp yardım saatine katılın.|b|sdg|1|10|180|1|kesif||mn|
workshop-free|Ücretsiz atölye bul|Belediye ya da kültür merkezinin bu haftaki ücretsiz etkinliğine gidin.|i|sdlg|1|12|120|1|kultur|||
mall-challenge|Küçük bütçe yarışı|Belli bir miktarla birbirinize en yaratıcı hediyeyi bulun.|b|dlg|2|8|60|2|eglence||ne|
thrift|İkinci el kombin|İkinci el dükkânlarında birbirinize kombin yapın.|i|dlg|2|6|90|2|eglence||n|
grand-bazaar|Kapalıçarşı'da kaybolun|Kapalıçarşı ya da Mısır Çarşısı'nda sokak sokak gezip hiç girmediğiniz bir dükkâna uğrayın.|i|sdlg|1|10|120|1|kesif|||market
boza-evening|Sıcak boza ve leblebi|Soğuk bir akşam bozacıya uğrayıp boza içip leblebi çıtlatın.|i|sdlg|1|8|45|1|yemek|w|eg|cafe
islands-bike|Adalar'da bisiklet|Vapurla adaya geçip bisiklet kiralayın ve ada turu atın.|o|sdlg|1|10|300|2|spor|psa|mn|pier
old-books|Sahaf avı|Sahafları gezip kapağı hoşunuza giden eski bir kitap bulun.|i|sdl|1|6|90|1|kesif|||bookshop
antique-hunt|Antika ve eski eşya avı|Antikacı sokaklarında bir eşyanın hikâyesini satıcıya sorun.|i|sdl|1|6|90|1|kesif||mn|
pottery|Seramik atölyesi|Çömlek çarkında ilk kâsenizi şekillendirin.|i|sdlg|1|10|120|3|sanat|||
chocolate-workshop|Çikolata atölyesi|Kendi çikolatanızı temperleyip kalıplayın.|i|dlg|2|10|120|3|yemek|||
pastry-class|Baklava ya da pasta atölyesi|Bir şefle tek bir tatlıyı baştan sona yapın.|i|dlg|2|10|150|3|yemek|||
turkish-coffee|Türk kahvesi ve fal|Kahveyi közde pişirip fincanı ters çevirin, birbirinizin falına bakın.|i|sdlg|1|8|60|1|yemek|||
backgammon-night|Tavla ve okey turnuvası|Kısa bir turnuva yapın, kaybeden çayları ısmarlasın.|i|dg|2|8|90|1|oyun|||
old-hammam|Tarihî hamamda keselenme|Tarihî bir hamamda sıcak mermerde dinlenip kese ve köpük yaptırın.|i|sdl|1|4|120|3|rahat|wa||hamam
bridge-fishing|Köprüde balık tutma|Olta alıp sahilde ya da köprüde birlikte balık tutmayı deneyin.|o|sdg|1|6|120|1|doga|psa|mg|pier
fish-bread|Balık ekmek yürüyüşü|İskelede balık ekmek yiyip sahilde yürüyün.|o|sdlg|1|8|75|1|yemek||n|pier
simit-tea|Simit ve çay molası|Fırından sıcak simit alıp sahilde çay içerek denize bakın.|o|sdlg|1|10|45|1|rahat||mn|
kite-flying|Uçurtma uçurun|Rüzgârlı bir tepede ya da geniş bir çimlikte uçurtma uçurun.|o|sdg|1|10|60|1|oyun|psa|nm|park
belgrad-forest|Orman yürüyüşü|İşaretli bir orman parkurunu yürüyüp yaprak sesi dinleyin.|o|sdlg|1|12|180|1|doga|pa|m|park
rainy-cafe|Yağmurlu gün kafesi|Pencere kenarında kitap ve sıcak içecekle yağmuru izleyin.|i|sdl|1|4|90|1|rahat|wa||cafe
soup-crawl|Çorba turu|Üç farklı çorbacıda birer kâse çorba içip puanlayın.|i|sdlg|1|8|90|1|yemek|w|ne|restaurant
open-mic|Açık mikrofon gecesi|Bir kafede sahneye çıkın ya da dinleyip alkışlayın.|i|sdg|1|12|120|1|eglence||eg|cafe
live-music|Canlı müzik akşamı|Küçük bir mekânda canlı müzik dinleyin.|i|dlg|2|12|150|2|eglence||eg|
palace-visit|Saray ve köşk gezisi|Bir sarayda ya da köşkte dönem odalarını gezip bahçesinde çay için.|b|sdlg|1|12|150|2|kultur||mn|historic
complex-architecture|Külliye ve avlu turu|Tarihî bir külliyenin avlusunda kubbe, kemer ve çinileri inceleyin.|b|sdl|1|8|90|1|kultur|||historic
cistern|Sarnıç ve yeraltı gezisi|Serin ve loş bir sarnıcın içinde yürüyün.|i|sdlg|1|12|75|2|kultur|||historic
tower-view|Kule manzarası|Bir kuleye çıkıp şehri tepeden izleyin.|b|sdlg|1|12|75|2|kesif||ne|viewpoint
sunset-sail|Gün batımı tekne turu|Küçük bir tekneyle gün batarken kıyıdan açılın.|o|dlg|2|12|120|3|kesif|sa|e|pier
bosphorus-dinner|Deniz manzaralı akşam yemeği|Manzaralı bir restoranda uzun bir akşam yemeği yiyin.|i|dl|2|8|150|3|yemek||e|restaurant
rooftop-view|Çatı katında çay ve manzara|Çatı kafesinde şehir ışıklarını izleyin.|b|sdlg|1|8|90|2|rahat|psa|e|cafe
skate-session|Kaykay ve paten seansı|Bir parkta birbirinize küçük numaralar öğretin.|o|sdg|1|10|75|1|spor|psa|n|park
trampoline|Trambolin parkı|Trambolinde zıplayıp birbirinizle yarışın.|i|dg|2|12|60|2|spor|||
laser-tag|Lazer tag|Takımlara ayrılıp bir arenada oynayın.|i|g|4|16|75|2|oyun|||
go-kart|Go-kart yarışı|Pistte birbirinize karşı birkaç tur atın.|b|dg|2|12|60|3|spor|||
film-camera|Tek kullanımlık kamera günü|Gün boyu film makinesiyle çekin, filmleri sonra bastırın.|o|sdlg|1|8|180|2|sanat|||
bazaar-market|Semt pazarı turu|Peynirci, turşucu ve balıkçı tezgâhlarında küçük tadımlar yapın.|o|sdlg|1|8|120|1|yemek||mn|market
ebru|Ebru atölyesi|Suyun üstüne ebru yapıp kâğıda aktarın.|i|sdlg|1|10|90|2|sanat|||
calligraphy|Hat ve kaligrafi|Kalemle ilk harflerinizi çizip güzel yazıyı deneyin.|i|sdl|1|8|75|2|sanat|||
shadow-play|Gölge oyunu|Kâğıttan figürler kesip evde kendi gölge oyununuzu oynayın.|i|dlg|2|8|90|1|sanat|wa|eg|
game-cafe|Kutu oyunu kafesi|Bir oyun kafesinde bilmediğiniz bir oyunu öğrenin.|i|dg|2|10|150|2|oyun|||cafe
bridge-night-walk|Köprüde gece yürüyüşü|Işıklı bir köprüde ya da sahilde gece yürüyüşü yapın.|o|sdl|1|6|60|1|kesif||eg|viewpoint
match-night|Maç akşamı|Takım formalarınızla maçı birlikte izleyin.|i|dg|2|12|120|1|eglence||eg|
solo-date|Kendinle randevu|Sevdiğiniz bir yere tek başınıza gidip telefonu cebe koyun.|b|s|1|1|120|2|rahat|||cafe
thermal-pool|Termal havuzda dinlenme|Termal bir havuzda yarım gün dinlenin.|i|sdlg|1|8|240|3|rahat|wa||pool
paragliding|Yamaç paraşütü|Tandem uçuşla şehri yukarıdan görün.|o|sdg|1|6|180|3|spor|spa|m|
day-escape|Günübirlik kaçamak|Bir saatlik mesafedeki bir sahil kasabasına ya da göle gidin.|o|dlg|2|12|600|3|kesif|psa|m|beach
matinee|Sabah seansı sineması|Sakin bir sabah seansında sevdiğiniz türden filme gidin.|i|sdlg|1|10|150|1|kultur||m|cinema
chamber-music|Oda müziği konseri|Bir konser salonunda orkestra ya da oda müziği dinleyin.|i|sdl|1|10|120|2|kultur|wa|e|
village-breakfast|Köy kahvaltısı|Şehrin dışında bir köy kahvaltısı sofrasında uzun uzun oturun.|b|dlg|2|12|180|2|yemek|psa|m|restaurant
gift-market|Yılbaşı pazarı|Süs, hediye ve sıcak içecek tezgâhlarında dolaşın.|o|sdlg|1|10|90|1|eglence|w|e|market
gallery-opening|Sergi açılışı|Bir galerinin açılışına gidip beğendiğiniz eseri seçin.|i|sdl|1|6|90|1|sanat||e|gallery
street-musicians|Sokak müzisyenleri turu|Sokak müzisyenlerini dinleyip birine bahşiş bırakın.|o|sdlg|1|8|60|1|eglence|psa|e|
festival-day|Festival ya da fuar günü|Bu hafta şehirde bir festival ya da fuar var mı bakıp gidin.|b|sdlg|1|12|180|2|eglence|||
skill-swap|Beceri takası|Herkes bildiği bir şeyi yirmi dakikada diğerlerine öğretsin.|i|sdlg|2|8|90|1|ogrenme|||
documentary-night|Belgesel gecesi|Merak ettiğiniz bir konuda belgesel izleyip sonra konuşun.|i|sdlg|1|8|120|1|ogrenme|wa|eg|
sign-language|İşaret dili dersi|Bir video dersle alfabeyi ve ilk selamlaşmaları öğrenin.|i|sdl|1|6|45|1|ogrenme|||
photo-lesson|Fotoğraf dersi|Işık ve kadraj üzerine kısa bir ders izleyip telefonla uygulayın.|b|sdl|1|6|90|1|ogrenme|||
history-walk-talk|Semt tarihi anlatısı|Bir semtin geçmişini okuyup o sokaklarda yürüyerek yerinde dinleyin.|o|sdlg|1|8|120|1|ogrenme|psa|mn|historic
star-app|Gökyüzü uygulamasıyla gece|Bir uygulamayla gezegenleri ve takımyıldızlarını tanıyın.|o|sdlg|1|8|60|1|ogrenme||g|
chess-lesson|Satranç dersi|Açılışları öğrenip birbirinize karşı oynayın.|i|sdg|1|4|60|1|ogrenme|||
local-museum|Küçük müze keşfi|Adını hiç duymadığınız küçük bir müzeyi bulup gezin.|i|sdlg|1|10|90|1|kultur||mn|museum
literature-reading|Şiir ve edebiyat okuması|Sevdiğiniz bir şiiri ya da paragrafı seçip sırayla sesli okuyun.|i|sdlg|1|8|60|1|kultur|wa|eg|
cultural-center|Kültür merkezi programı|Bu haftaki ücretsiz tiyatro, söyleşi ya da atölyeye bakıp birine gidin.|i|sdlg|1|10|120|1|kultur||e|
chef-table|Şef masası akşamı|Küçük bir şef masasında tadım menüsünü sırayla deneyin.|i|dl|2|6|150|3|yemek||e|restaurant
concert-night|Konser akşamı|Sevdiğiniz bir sanatçının konserine bilet alın.|i|sdlg|1|12|180|3|eglence||eg|
weekend-getaway|Hafta sonu kaçamağı|Bir gece kalacağınız küçük bir otel ya da pansiyon bulun.|b|dlg|2|8|1440|3|kesif|||
scuba-try|Dalış denemesi|Havuzda ya da denizde ilk tüplü dalışınızı deneyin.|o|sdg|1|6|180|3|spor|sa|m|pool
`;

const teamNames: Record<string, Team> = { s: 'solo', d: 'duo', l: 'lovers', g: 'group' };
const seasonNames: Record<string, Season> = { w: 'winter', p: 'spring', s: 'summer', a: 'autumn' };
const timeNames: Record<string, DayPart> = { m: 'morning', n: 'noon', e: 'evening', g: 'night' };
const environments = { i: 'Indoor', o: 'Outdoor', b: 'Any' } as const;
const decode = <T,>(codes: string, names: Record<string, T>) => [...codes].map(c => names[c]);

export const catalog: Activity[] = rows.trim().split('\n').map(row => {
  const [id, title, description, environment, teams, min, max, minutes, budget, category, seasons, times, place] = row.split('|');
  return {
    id, title, description, environment: environments[environment as 'i'], teams: decode(teams, teamNames),
    min: Number(min), max: Number(max), minutes: Number(minutes), budget: Number(budget) as 1 | 2 | 3, category: category as Category,
    ...(seasons && { seasons: decode(seasons, seasonNames) }), ...(times && { times: decode(times, timeNames) }), ...(place && { place }),
  };
});
export const activityById = new Map(catalog.map(a => [a.id, a]));
