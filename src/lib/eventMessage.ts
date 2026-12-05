export type SharedEvent = { title: string; date: Date; location: string; map?: string };

// The text the server writes when an event is sent to a group.
const shape = /^(.+) — (\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):\d{2} — (.+?)(?:\n(https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?[\d.]+,-?[\d.]+))?$/;

export function parseEventMessage(text: string): SharedEvent | undefined {
  const match = shape.exec(text);
  if (!match) return;
  const [, title, day, month, year, hour, minute, location, map] = match;
  return { title, date: new Date(+year, +month - 1, +day, +hour, +minute), location, map };
}

/** The same text the server writes, so a plan sent from the app reads as an event card too. */
export const eventMessage = (title: string, at: number, location: string, point?: { lat: number; lon: number }) =>
  `${title.slice(0, 100)} — ${new Date(at).toLocaleString('tr-TR')} — ${location.slice(0, 150)}${point ? `\nhttps://www.google.com/maps/search/?api=1&query=${point.lat},${point.lon}` : ''}`;

export type SharedPost = { kind: 'call' | 'memory'; author: string; title: string; location: string; when?: string; lookingFor?: string; date?: Date; map?: string };

const months = ['oca', 'şub', 'mar', 'nis', 'may', 'haz', 'tem', 'ağu', 'eyl', 'eki', 'kas', 'ara'];
function readDate(text: string): Date | undefined {
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (full) return new Date(+full[1], +full[2] - 1, +full[3]);
  const dotted = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(text);
  if (dotted) return new Date(+dotted[3], +dotted[2] - 1, +dotted[1]);
  const named = /^(\d{1,2}) (\p{L}{3})/u.exec(text);
  const month = named ? months.indexOf(named[2].toLocaleLowerCase('tr')) : -1;
  if (month >= 0) return new Date(new Date().getFullYear(), month, +named![1]);
}

/** A feed post sent into a chat. */
export function parseSharedPost(text: string): SharedPost | undefined {
  const lines = text.split('\n');
  const head = /^Akıştan bir (çağrı|anı) · @(\S+)$/.exec(lines[0]);
  if (!head) return;
  const map = /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?[\d.]+,-?[\d.]+$/.test(lines.at(-1)!) ? lines.pop() : undefined;
  if (lines.length < 3) return;
  const meta = lines.pop()!.split(' · ');
  const title = lines.slice(1).join('\n');
  if (head[1] === 'anı') return { kind: 'memory', author: head[2], title, location: meta.slice(1).join(' · ').trim(), date: readDate(meta[0].trim()), map };
  if (meta.length < 3) return;
  const lookingFor = meta.pop()!, when = meta.pop()!;
  return { kind: 'call', author: head[2], title, location: meta.join(' · '), when, lookingFor, date: readDate(when), map };
}

export function mapPoint(url?: string) {
  const found = url && /query=(-?[\d.]+),(-?[\d.]+)$/.exec(url);
  return found ? { lat: Number(found[1]), lon: Number(found[2]) } : undefined;
}

/** One line for chat lists, instead of the raw text of a shared card. */
export function previewText(text: string) {
  const event = parseEventMessage(text);
  if (event) return `Etkinlik · ${event.title}`;
  const post = parseSharedPost(text);
  return post ? `${post.kind === 'memory' ? 'Anı' : 'Akış'} · ${post.title}` : text;
}
