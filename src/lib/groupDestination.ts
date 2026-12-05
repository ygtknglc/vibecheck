export type GroupDestination={kind:'poll'|'idea'|'plan'|'message';id?:string;version?:string};
export function notificationDestination(item:{kind:string;source?:string}):GroupDestination{
 const [type,id]=String(item.source||'').split(':');
 if(type==='quick-poll')return {kind:'poll',id};
 if(type==='idea')return {kind:'idea',id};
 if(type==='rsvp')return {kind:'plan',version:id};
 if(type==='message')return {kind:'message',id};
 if(['plan','complete','cancel','reminder','deadline','deadline-update'].includes(type))return {kind:'plan',id};
 return {kind:item.kind==='message'?'message':'plan'};
}
