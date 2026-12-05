import {intersectAvailability,rotatingWinner} from '../src/lib/planning';
import type {GroupState} from './groupState';

// Pure decision logic: no clocks, HTTP or database. Only eligible, positive
// ballots participate; the caller commits the decision and notifications together.
export function chooseGuidedOutcome(state:GroupState,people:{id:number}[],now:number){
  const answered=new Set(state.guided?.answered||[]);
  const going=people.filter(m=>answered.has(m.id)&&!state.declinedIdeas?.includes(m.id)&&state.ideas.some(i=>i.votes.includes(m.id)));
  if(!going.length)return {kind:'declined'} as const;
  const slot=intersectAvailability(going.map(m=>state.availability[String(m.id)]||[])).find(s=>s.start>now);
  if(!slot)return {kind:'conflict'} as const;
  const ids=new Set(going.map(m=>m.id));
  const ideas=state.ideas.map(i=>({...i,votes:[...new Set(i.votes)].filter(v=>ids.has(v))}));
  const wins={...state.authorWins};
  if(state.lastSelection?.planId===state.planId)wins[String(state.lastSelection.authorId)]=Math.max(0,(wins[String(state.lastSelection.authorId)]||0)-1);
  const idea=rotatingWinner(ideas,wins);
  const place=[...(state.placeOptions||[])].sort((a,b)=>new Set(b.votes.filter(v=>ids.has(v))).size-new Set(a.votes.filter(v=>ids.has(v))).size)[0];
  if(!idea?.votes.length||!place)return {kind:'incomplete'} as const;
  return {kind:'selected',going,slot,idea,place} as const;
}
