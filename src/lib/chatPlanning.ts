export type PlanningPoint={lat:number;lng:number;name?:string;address?:string};
export type PlanSlot={start:number;end:number};
export type ChatPlanning={stage:'collecting'|'voting';collectUntil:number;voteUntil:number;answered:number[];createdAt:number;conflict?:boolean;audience?:number[]};
export type PlaceOption={id:string;point:PlanningPoint;authorId:number;votes:number[]};
export function validPoint(p:unknown):p is PlanningPoint {const v=p as PlanningPoint;return !!v&&Number.isFinite(v.lat)&&Number.isFinite(v.lng)&&Math.abs(v.lat)<=90&&Math.abs(v.lng)<=180;}
export function validSlots(slots:unknown):slots is PlanSlot[]{return Array.isArray(slots)&&slots.length>0&&slots.length<=30&&slots.every(s=>s&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>Date.now()&&s.end>s.start&&s.end-s.start<=86400000&&s.start<Date.now()+366*86400000);}
