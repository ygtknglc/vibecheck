import {useMemo,useState,type ReactNode} from 'react';
import {Image,MapPin,Megaphone} from 'lucide-react';
import {EventDate,eventTime} from './EventDate';
import {PlacesMap} from './linkle/PlacesMap';
import {mapPoint,parseEventMessage,parseSharedPost} from '../lib/eventMessage';

function CardMap({name,url}:{name:string;url:string}){
 const [open,setOpen]=useState(false);
 const places=useMemo(()=>{const point=mapPoint(url);return point?[{name,...point}]:[];},[name,url]);
 if(!places.length)return null;
 return <><button type="button" className="shared-event-map" aria-expanded={open} onClick={()=>setOpen(!open)}><MapPin size={15} aria-hidden="true"/>{open?'Haritayı kapat':'Haritada gör'}</button>{open&&<PlacesMap places={places} selected={0} onSelect={()=>{}}/>}</>;
}

/** Events and feed posts sent into a chat show as cards; anything else returns null. */
export function sharedCard(text:string):ReactNode{
 const event=parseEventMessage(text);
 if(event)return <div className="shared-event" data-testid="shared-event">
  <div className="shared-event-top"><EventDate date={event.date}/><span className="min-w-0"><strong>{event.title}</strong><small>{eventTime(event.date)}</small><small>{event.location}</small></span></div>
  {event.map&&<CardMap name={event.location} url={event.map}/>}
 </div>;
 const post=parseSharedPost(text);
 if(!post)return null;
 const Icon=post.kind==='memory'?Image:Megaphone;
 return <div className="shared-event" data-testid="shared-event">
  <div className="shared-event-top">{post.date?<EventDate date={post.date}/>:<span className="event-date"><Icon size={20} aria-hidden="true"/></span>}<span className="min-w-0"><strong>{post.title}</strong>{post.when&&<small>{post.when}</small>}{post.location&&<small>{post.location}</small>}<small>{post.kind==='memory'?'Anı':post.lookingFor} · @{post.author}</small></span></div>
  {post.map&&<CardMap name={post.location} url={post.map}/>}
 </div>;
}
