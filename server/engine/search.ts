import { catalog, type Activity, type Team } from './catalog';
import { moment, toIdea } from './rank';
import type { Idea } from '../../src/lib/linkPlan';

export type Constraints = { environment?: 'Home' | 'Indoor' | 'Outdoor'; cheap: boolean; team?: Team };

/** A whole word or the start of one: Turkish letters rule out \b. */
const says = (text: string, words: string) => new RegExp(`(?<!\\p{L})(?:${words})`, 'u').test(text);

/**
 * The model matches meaning but misses conditions ("evde oturmak istemiyorum" comes back with things to do at home),
 * so the few conditions people often type are read here and applied as filters.
 */
export function constraintsOf(query: string): Constraints {
  const text = query.toLocaleLowerCase('tr');
  // Refusals are read first: "dışarı çıkacak halim yok" names the outside and means the opposite.
  const staying = says(text, 'çıkmak istemi|çıkacak halim yok');
  const leaving = says(text, 'evde(?:n)? (?:oturmak|oturmaktan|durmak|kalmak|kalmaktan) (?:istemi|sıkıl|bık)|evden çık|ev havası|dört duvar|dışarı(?:da|ya)?(?!\\p{L})|açık hava|temiz hava|park(?:ta|a)(?!\\p{L})|güneş|doğa(?:da|yla|ya)');
  const home = says(text, 'evde(?!\\p{L})|koltu[kğ]|pijama|battaniye|salonda');
  const sheltered = says(text, 'içeride|içerde|kapalı|yağmur(?!lu)|sağanak|soğuk|buz gibi');
  const environment = staying ? 'Home' : leaving ? 'Outdoor' : home ? 'Home' : sheltered ? 'Indoor' : undefined;
  const team: Team | undefined = says(text, 'sevgili|sevdiğim kişi|eşimle|kız arkadaşım|erkek arkadaşım|flört|yıl ?dönüm|romantik') ? 'lovers'
    : says(text, 'kalabalı|arkadaş grubu|arkadaşlarla|grupça|ekipçe|ekibiz|(?:üç|dört|beş|altı|yedi|sekiz|on|[3-9]) kişiyiz|toplanaca') ? 'group'
      : says(text, 'tek başı|kendi başı|yalnız(?:ım|lık| başıma| kal| takıl| gid|(?=\\s*(?:$|[.!?,])))|kimse olmadan|kendime') ? 'solo' : undefined;
  const cheap = says(text, 'param (?:yok|bitti|az)|parasız|ücretsiz|bedava|beleş|ucuz|masrafsız|pahalı olmasın|beş kuruş|bütçe(?:m)? (?:az|dar|kısıtlı|yok)|bütçe dostu|öğrenci bütçe|ay sonu|para harcamak istemi');
  return { ...(environment && { environment }), cheap, ...(team && { team }) };
}

const teamNote: Record<Team, string> = { solo: 'tek başına', duo: 'ikili', lovers: 'sevgiliyle', group: 'grupça' };
const environmentNote = { Home: 'evde', Indoor: 'kapalı mekânda', Outdoor: 'dışarıda' };
/** At home means indoors with no venue to travel to. */
const fits = (a: Activity, environment: Constraints['environment']) => !environment
  || (environment === 'Home' ? a.environment !== 'Outdoor' && !a.place : a.environment === 'Any' || a.environment === environment);

/** The four activities closest to what was typed, within its conditions and this season. */
export function searchIdeas(query: string, scores: Map<string, number>, { area, now, hidden }: { area: string; now: number; hidden?: Set<string> }): { ideas: Idea[]; note?: string } {
  const { environment, cheap, team } = constraintsOf(query);
  const { season } = moment(now);
  const ranked = catalog.filter(a => fits(a, environment)
    && (!cheap || a.budget === 1) && (!team || a.teams.includes(team))
    && (!a.seasons || a.seasons.includes(season)) && !hidden?.has(a.id))
    .sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0));
  const picked: Activity[] = [];
  for (const a of ranked) {
    if (picked.length < 4 && picked.filter(p => p.category === a.category).length < 2) picked.push(a);
  }
  const applied = [environment && environmentNote[environment], cheap && 'ucuz', team && teamNote[team]].filter(Boolean).join(', ');
  return { ideas: picked.map(a => toIdea(a, area)), ...(applied && { note: `Süzgeç: ${applied}.` }) };
}
