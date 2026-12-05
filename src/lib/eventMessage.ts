export type SharedEvent = { title: string; date: Date; location: string; map?: string };

// The text the server writes when an event is sent to a group.
const shape = /^(.+) — (\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):\d{2} — (.+?)(?:\n(https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?[\d.]+,-?[\d.]+))?$/;

export function parseEventMessage(text: string): SharedEvent | undefined {
  const match = shape.exec(text);
  if (!match) return;
  const [, title, day, month, year, hour, minute, location, map] = match;
  return { title, date: new Date(+year, +month - 1, +day, +hour, +minute), location, map };
}
