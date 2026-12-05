const istanbul = 'Adalar|Arnavutköy|Ataşehir|Avcılar|Bağcılar|Bahçelievler|Bakırköy|Başakşehir|Bayrampaşa|Beşiktaş|Beykoz|Beylikdüzü|Beyoğlu|Büyükçekmece|Çatalca|Çekmeköy|Esenler|Esenyurt|Eyüpsultan|Fatih|Gaziosmanpaşa|Güngören|Kadıköy|Kağıthane|Kartal|Küçükçekmece|Maltepe|Pendik|Sancaktepe|Sarıyer|Silivri|Sultanbeyli|Sultangazi|Şile|Şişli|Tuzla|Ümraniye|Üsküdar|Zeytinburnu';
const provinces = 'İstanbul|Ankara|İzmir|Adana|Adıyaman|Afyonkarahisar|Ağrı|Aksaray|Amasya|Antalya|Ardahan|Artvin|Aydın|Balıkesir|Bartın|Batman|Bayburt|Bilecik|Bingöl|Bitlis|Bolu|Burdur|Bursa|Çanakkale|Çankırı|Çorum|Denizli|Diyarbakır|Düzce|Edirne|Elazığ|Erzincan|Erzurum|Eskişehir|Gaziantep|Giresun|Gümüşhane|Hakkari|Hatay|Iğdır|Isparta|Kahramanmaraş|Karabük|Karaman|Kars|Kastamonu|Kayseri|Kırıkkale|Kırklareli|Kırşehir|Kilis|Kocaeli|Konya|Kütahya|Malatya|Manisa|Mardin|Mersin|Muğla|Muş|Nevşehir|Niğde|Ordu|Osmaniye|Rize|Sakarya|Samsun|Siirt|Sinop|Sivas|Şanlıurfa|Şırnak|Tekirdağ|Tokat|Trabzon|Tunceli|Uşak|Van|Yalova|Yozgat|Zonguldak';

/** İstanbul districts and every province, as they are stored in the location preference. */
export const places: string[] = [...provinces.split('|'), ...istanbul.split('|').map(district => `${district}, İstanbul`)];

export const popular = ['İstanbul', 'Kadıköy, İstanbul', 'Beşiktaş, İstanbul', 'Üsküdar, İstanbul', 'Şişli, İstanbul', 'Beyoğlu, İstanbul', 'Ankara', 'İzmir', 'Antalya', 'Bursa'];

// Typing without Turkish letters should still find the place.
const plain = (text: string) => text.trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchPlaces(query: string): string[] {
  const wanted = plain(query);
  if (!wanted) return [];
  const rank = (place: string) => { const name = plain(place.split(',')[0]); return name.startsWith(wanted) ? 0 : name.includes(wanted) ? 1 : plain(place).includes(wanted) ? 2 : 3; };
  return places.map(place => [place, rank(place)] as const).filter(([, score]) => score < 3).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([place]) => place);
}
