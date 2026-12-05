import {MapPin} from 'lucide-react';
import {EventDate,eventTime} from './EventDate';
import type {SharedEvent} from '../lib/eventMessage';
export function SharedEventCard({event}:{event:SharedEvent}){
 return <div className="shared-event" data-testid="shared-event">
  <div className="shared-event-top"><EventDate date={event.date}/><span className="min-w-0"><strong>{event.title}</strong><small>{eventTime(event.date)}</small><small>{event.location}</small></span></div>
  {event.map&&<a href={event.map} target="_blank" rel="noreferrer"><MapPin size={15} aria-hidden="true"/>Buluşma yerini haritada aç ↗</a>}
 </div>;
}
