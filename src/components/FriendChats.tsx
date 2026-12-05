import {previewText} from '../lib/eventMessage';
import {useEffect,useState} from 'react';
import {UserPlus,Users,X} from 'lucide-react';
import {api} from '../sync/api';
export type FriendChat={id:number;name:string;preview:string;unread:number;at:number};
export type Friend={id:number;name:string;username:string};
/** One-to-one chats plus friends who have not written yet, for the home list. */
export function useFriendChats(){
 const [chats,setChats]=useState<FriendChat[]>([]);const [friends,setFriends]=useState<Friend[]>([]);const [error,setError]=useState('');
 useEffect(()=>{let mounted=true;const load=async()=>{try{const [friends,conversations]=await Promise.all([api<any[]>('/api/friends'),api<any[]>('/api/messages')]);if(!mounted)return;const talked:FriendChat[]=conversations.map(c=>({id:c.peerId,name:c.name,preview:c.status==='incoming'?'Mesaj isteği':previewText(c.text),unread:c.unread,at:c.created_at}));const quiet:FriendChat[]=friends.filter(f=>f.relation==='friends'&&!talked.some(c=>c.id===f.id)).map(f=>({id:f.id,name:f.name,preview:'Mesaj yaz',unread:0,at:0}));setChats([...talked,...quiet]);setFriends(friends.filter(f=>f.relation==='friends'));setError('');}catch(e){if(mounted)setError(e instanceof Error?e.message:'Sohbetler yüklenemedi.');}};void load();const refresh=()=>void load();window.addEventListener('app-refresh',refresh);window.addEventListener('mutation-committed',refresh);const timer=setInterval(()=>{if(!document.hidden)void load();},30000);return()=>{mounted=false;clearInterval(timer);window.removeEventListener('app-refresh',refresh);window.removeEventListener('mutation-committed',refresh);};},[]);
 return {chats,friends,error};
}
/** Threads open in the existing contacts dialog. */
export function FriendRow({chat,time}:{chat:FriendChat;time:string}){
 return <button className="group-row" onClick={()=>window.dispatchEvent(new CustomEvent('open-contact',{detail:{id:chat.id}}))}><span className="feed-avatar" aria-hidden="true">{chat.name.slice(0,1).toLocaleUpperCase('tr')}</span><span className="flex-1 min-w-0"><span className="block font-medium text-[15px] leading-5 truncate">{chat.name}</span><span className="block text-xs text-periwinkle/55 mt-1 truncate">{chat.preview}</span></span><span className="shrink-0 text-right"><span className="block text-[11px] text-periwinkle/40">{time}</span>{!!chat.unread&&<span aria-label={`${chat.unread} okunmamış mesaj`} className="unread-count">{chat.unread}</span>}</span></button>;
}
/** What the plus button offers: write to a friend, start a group, or find someone. */
export function NewChat({friends,close,newGroup}:{friends:Friend[];close:()=>void;newGroup:()=>void}){
 const open=(event:string,detail?:object)=>{close();window.dispatchEvent(new CustomEvent(event,{detail}));};
 return <div data-app-dialog role="dialog" aria-modal="true" aria-label="Yeni sohbet" tabIndex={-1} className="plan-dialog" onClick={e=>{if(e.target===e.currentTarget)close();}}><section className="plan-dialog-sheet">
  <header className="plan-dialog-header"><h2 className="font-bold">Yeni sohbet</h2><button data-dialog-close aria-label="Yeni sohbeti kapat" onClick={close}><X size={20}/></button></header>
  <div className="plan-dialog-body space-y-1">
   <button aria-label="Yeni grup" className="new-chat-action" onClick={()=>{close();newGroup();}}><span><Users size={19} aria-hidden="true"/></span>Yeni grup</button>
   <button aria-label="Arkadaş ekle" className="new-chat-action" onClick={()=>open('open-connections')}><span><UserPlus size={19} aria-hidden="true"/></span>Arkadaş ekle</button>
   <p className="pt-3 pb-1 text-xs opacity-50">Arkadaşların</p>
   {!friends.length&&<p className="py-2 text-sm opacity-60">Henüz arkadaşın yok.</p>}
   {friends.map(f=><button key={f.id} className="group-row" onClick={()=>open('open-contact',{id:f.id})}><span className="feed-avatar" aria-hidden="true">{f.name.slice(0,1).toLocaleUpperCase('tr')}</span><span className="min-w-0"><span className="block text-[15px] font-medium truncate">{f.name}</span><span className="block text-xs opacity-50">@{f.username}</span></span></button>)}
  </div>
 </section></div>;
}
