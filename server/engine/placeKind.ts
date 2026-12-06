// Plain words people type for a plan, matched to a kind of place. First match wins.
const rules: [RegExp, string][] = [
  [/gün batımı|manzara|seyir|terası?/, 'viewpoint'],
  [/bowling/, 'bowling'], [/bilardo|oyun|langırt|dart/, 'billiards'], [/kaçış|escape/, 'escape'], [/karaoke/, 'karaoke'],
  [/halı saha|futbol|maç/, 'pitch'], [/tırman/, 'climbing'], [/havuz|yüz/, 'pool'], [/buz|paten/, 'ice'],
  [/plaj|deniz|kumsal/, 'beach'], [/hamam/, 'hamam'], [/vapur|iskele|boğaz turu/, 'pier'],
  [/film|sinema/, 'cinema'], [/tiyatro/, 'theatre'], [/müze/, 'museum'], [/sergi|galeri/, 'gallery'],
  [/kitap/, 'bookshop'], [/hayvanat/, 'zoo'], [/akvaryum/, 'aquarium'], [/lunapark/, 'theme'], [/pazar|çarşı/, 'market'],
  [/yemek|restoran|akşam|öğle|kahvaltı|brunch|balık|pizza|burger|tatlı|dondurma/, 'restaurant'],
  [/kahve|kafe|çay|içelim|içki|bira|sohbet|buluş/, 'cafe'],
  [/yürüyüş|piknik|bisiklet|koşu|spor|doğa|park|gezi/, 'park'],
];
export function kindFor(text: string): string {
  const t = text.toLocaleLowerCase('tr');
  return rules.find(([pattern]) => pattern.test(t))?.[1] ?? 'cafe';
}
