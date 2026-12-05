import type { Activity } from './catalog';

// Thirty photos cover the catalog: each activity gets the closest subject, anything new falls back to its category.
const subjects: Record<string, string> = {
  'spor-1': 'mini-golf arcade bowling', 'spor-2': 'home-workout fitness-class vr climbing', 'spor-3': 'volleyball basketball dodgeball badminton frisbee paintball football indoor-football', 'doga-1': 'cycling skating running outdoor-gym yoga-park orienteering birdwatching horse camping spring-bloom volunteer-shelter animal-feed meditation zoo escape hike forest park-walk autumn-leaves',
  'doga-2': 'love-letter-bench first-date-route snow skiing sunset sunrise', 'doga-3': 'pool canoe aquarium volunteer-clean hammam coast-walk beach-day sea-swim', 'sanat-1': 'knit art-date', 'sanat-2': 'collage memory-box origami color-hunt street-art painting',
  'sanat-3': 'journal write-story drawing sketch-walk portrait', 'yemek-1': 'new-cuisine breakfast-out quiz-pub dinner potluck fine-dinner', 'yemek-2': 'dessert-lab coffee-lab taste-test cook pizza-night cooking-class world-kitchen',
  'yemek-3': 'bbq indoor-picnic ice-cream picnic breakfast', 'oyun-1': 'chess puzzle table-football board-game game-marathon', 'oyun-2': 'darts ping-pong table-tennis-park billiards', 'oyun-3': 'console-night coop-game',
  'kultur-1': 'workshop-free museum gallery', 'kultur-2': 'silent-movie theatre standup', 'kultur-3': 'short-video blanket-fort cinema outdoor-cinema film movie-marathon',
  'eglence-1': 'music playlist instrument karaoke', 'eglence-2': 'dance-home dance-class open-concert concert-hall', 'eglence-3': 'theme-park', 'rahat-1': 'questions tabu vampire quiz coffee-chat tea-garden',
  'rahat-2': 'book-park read-home', 'rahat-3': 'candle home-spa candle-making', 'kesif-1': 'photo-walk historic-walk architecture random-bus treasure-hunt night-view winter-chestnut walk city-route viewpoint',
  'kesif-2': 'ferry boat', 'kesif-3': 'mall-challenge thrift street-food flea-market', 'ogrenme-1': 'language online-course library bookshop', 'ogrenme-2': 'stargazing planetarium',
  'ogrenme-3': 'room-reset plant-care plant-walk',
};
const own = new Map(Object.entries(subjects).flatMap(([photo, ids]) => ids.split(' ').map(id => [id, photo] as const)));

export function photoFor({ id, category }: Pick<Activity, 'id' | 'category'>) {
  const spread = [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3 + 1;
  return `/ideas/${own.get(id) || `${category}-${spread}`}.jpg`;
}
