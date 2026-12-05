/** A tear-off date block, shared by event cards and event messages. */
export function EventDate({date}:{date:Date}){
 return <span className="event-date" data-testid="event-date"><span>{date.toLocaleDateString('tr-TR',{month:'short'})}</span><strong>{date.getDate()}</strong></span>;
}
export const eventTime=(date:Date)=>`${date.toLocaleDateString('tr-TR',{day:'numeric',month:'short',weekday:'short'})}, ${date.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}`;
