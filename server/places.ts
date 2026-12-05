import type { Venue } from '../src/types';
export async function searchVenues(activity: string, city: string): Promise<Venue[]> {
  if (!process.env.GOOGLE_PLACES_API_KEY) throw new Error('PLACES_NOT_CONFIGURED');
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.rating,places.priceLevel,places.googleMapsUri,places.internationalPhoneNumber,places.attributions' },
    body: JSON.stringify({ textQuery: `${activity} ${city}`, languageCode: 'tr', pageSize: 5 }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('PLACES_UNAVAILABLE');
  const data = await response.json();
  if (!Array.isArray(data.places)) return [];
  const prices: Record<string, string> = { PRICE_LEVEL_FREE: 'Ücretsiz', PRICE_LEVEL_INEXPENSIVE: '₺', PRICE_LEVEL_MODERATE: '₺₺', PRICE_LEVEL_EXPENSIVE: '₺₺₺', PRICE_LEVEL_VERY_EXPENSIVE: '₺₺₺₺' };
  return data.places.map((place: any) => ({ name: place.displayName?.text || '', address: place.formattedAddress || '', rating: place.rating || 0,
    price: prices[place.priceLevel] || 'Fiyat belirtilmemiş', distance: 'Google Maps', mapsUrl: place.googleMapsUri,
    phone: place.internationalPhoneNumber, attributions: (place.attributions || []).map((a: any) => a.provider).filter((p: unknown) => typeof p === 'string') })).filter((p: Venue) => p.name && p.address);
}
