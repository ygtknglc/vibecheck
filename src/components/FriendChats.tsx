import {useEffect,useState} from 'react';
import {api} from '../sync/api';
export type FriendChat={id:number;name:string;preview:string;unread:number;at:number};
/** One-to-one chats plus friends who have not written yet, for the home list. */
export function useFriendChats(){
 const [chats,setChats]=useState<FriendChat[]>([]);const [error,setError]=useState('');
 useEffect(()=>{let mounted=true;const load=async()=>{try{const [friends,conversations]=await Promise.all([api<any[]>('/api/friends'),api<any[]>('/api/messages')]);if(!mounted)return;const talked:FriendChat[]=conversations.map(c=>({id:c.peerId,name:c.name,preview:c.status==='incoming'?'Mesaj isteği':c.text,unread:c.unread,at:c.created_at}));const quiet:FriendChat[]=friends.filter(f=>f.relation==='friends'&&!talked.some(c=>c.id===f.id)).map(f=>({id:f.id,name:f.name,preview:'Mesaj yaz',unread:0,at:0}));setChats([...talked,...quiet]);setError('');}catch(e){if(mounted)setError(e instanceof Error?e.message:'Sohbetler yüklenemedi.');}};void load();const refresh=()=>void load();window.addEventListener('app-refresh',refresh);window.addEventListener('mutation-committed',refresh);const timer=setInterval(()=>{if(!document.hidden)void load();},30000);return()=>{mounted=false;clearInterval(timer);window.removeEventListener('app-refresh',refresh);window.removeEventListener('mutation-committed',refresh);};},[]);
 return {chats,error};
}
/** Threads open in the existing contacts dialog. */
export function FriendRow({chat,time}:{chat:FriendChat;time:string}){
 return <button className="group-row" onClick={()=>window.dispatchEvent(new CustomEvent('open-contact',{detail:{id:chat.id}}))}><span className="feed-avatar" aria-hidden="true">{chat.name.slice(0,1).toLocaleUpperCase('tr')}</span><span className="flex-1 min-w-0"><span className="block font-medium text-[15px] leading-5 truncate">{chat.name}</span><span className="block text-xs text-periwinkle/55 mt-1 truncate">{chat.preview}</span></span><span className="shrink-0 text-right"><span className="block text-[11px] text-periwinkle/40">{time}</span>{!!chat.unread&&<span aria-label={`${chat.unread} okunmamış mesaj`} className="unread-count">{chat.unread}</span>}</span></button>;
}
