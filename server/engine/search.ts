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
  const leaving = says(text, 'evde (?:oturmak|durmak|kalmak) istemi|evden çık|dışarı|açık hava');
  const environment = leaving ? 'Outdoor' : says(text, 'evde(?!\\p{L})') ? 'Home'
    : says(text, 'içeride|içerde|kapalı|yağmur(?!lu)') ? 'Indoor' : undefined;
  const team: Team | undefined = says(text, 'sevgili|eşimle') ? 'lovers'
    : says(text, 'kalabalı|arkadaş grubu|arkadaşlarla|grupça|ekipçe') ? 'group'
      : says(text, 'tek başı|kendi başı|yalnızım') ? 'solo' : undefined;
  return { ...(environment && { environment }), cheap: says(text, 'param yok|parasız|ücretsiz|bedava|ucuz'), ...(team && { team }) };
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
