export type Interval = { start: number; end: number };
export function parseTime(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match || +match[1] > 24 || +match[2] > 59 || (+match[1] === 24 && +match[2] !== 0)) return NaN;
  return +match[1] + +match[2] / 60;
}
export function formatTime(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function intersectAvailability(groups: Interval[][]): Interval[] {
  if (!groups.length || groups.some(group => !group.length)) return [];
  let result = groups[0].filter(i => Number.isFinite(i.start) && Number.isFinite(i.end) && i.end > i.start);
  for (const group of groups.slice(1)) {
    result = result.flatMap(a => group.map(b => ({ start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) })).filter(i => i.end > i.start));
  }
  const merged: Interval[] = [];
  for (const interval of result.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}
export function pollWinner<T extends { id: string; votedBy: string[] }>(ideas: T[], preferredId?: string): T | undefined {
  const max = Math.max(...ideas.map(i => new Set(i.votedBy).size));
  const leaders = ideas.filter(i => new Set(i.votedBy).size === max);
  return leaders.find(i => i.id === preferredId) || leaders[0];
}
export function upcomingDay(day: number, now = new Date()) {
  const date = new Date(now); date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + ((day - date.getDay() + 7) % 7 || 7));
  return date;
}

// Rotate tied choices between authors with fewer previously selected plans.
export function rotatingWinner<T extends { authorId: number; votes: number[] }>(ideas: T[], wins: Record<string, number> = {}): T | undefined {
  const max = Math.max(...ideas.map(i => i.votes.length));
  return ideas.filter(i => i.votes.length === max).reduce<T | undefined>((best, idea) =>
    !best || (wins[String(idea.authorId)] || 0) < (wins[String(best.authorId)] || 0) ? idea : best, undefined);
}

export function availabilityAlternatives(members: {id:number;name:string}[], availability: Record<string, Interval[]>, now: number) {
  const points = [...new Set(members.flatMap(m => (availability[String(m.id)] || [])
    .filter(i => i.end > now).flatMap(i => [Math.max(now, i.start), i.end])))].sort((a,b) => a-b);
  const candidates: {start:number;end:number;available:number[];unavailable:number[];unknown:number[]}[] = [];
  for (let i=0;i<points.length-1;i++) {
    const start=points[i], end=points[i+1];
    const available=members.filter(m => (availability[String(m.id)] || []).some(s => s.start <= start && s.end >= end)).map(m=>m.id);
    if (!available.length) continue;
    const unknown=members.filter(m => !availability[String(m.id)]?.length).map(m=>m.id);
    const unavailable=members.filter(m => !available.includes(m.id) && !unknown.includes(m.id)).map(m=>m.id);
    const last=candidates.at(-1);
    if(last && last.end===start && JSON.stringify(last.available)===JSON.stringify(available)) last.end=end;
    else candidates.push({start,end,available,unavailable,unknown});
  }
  return candidates.sort((a,b)=>b.available.length-a.available.length || a.start-b.start).slice(0,3);
}
