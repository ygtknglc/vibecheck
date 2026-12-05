import {useEffect,useState} from 'react';
import {UserPlus} from 'lucide-react';
import {api} from '../sync/api';
type Chat={id:number;name:string;username:string;preview:string;unread:number};
/** One-to-one chats and friends. Threads open in the existing contacts dialog. */
export function FriendChats(){
 const [chats,setChats]=useState<Chat[]|null>(null);const [error,setError]=useState('');
 useEffect(()=>{let mounted=true;const load=async()=>{try{const [friends,conversations]=await Promise.all([api<any[]>('/api/friends'),api<any[]>('/api/messages')]);if(!mounted)return;const talked:Chat[]=conversations.map(c=>({id:c.peerId,name:c.name,username:c.username,preview:c.status==='incoming'?'Mesaj isteği':c.text,unread:c.unread}));const quiet:Chat[]=friends.filter(f=>f.relation==='friends'&&!talked.some(c=>c.id===f.id)).map(f=>({id:f.id,name:f.name,username:f.username,preview:'Mesaj yaz',unread:0}));setChats([...talked,...quiet]);setError('');}catch(e){if(mounted)setError(e instanceof Error?e.message:'Sohbetler yüklenemedi.');}};void load();const refresh=()=>void load();window.addEventListener('app-refresh',refresh);window.addEventListener('mutation-committed',refresh);const timer=setInterval(()=>{if(!document.hidden)void load();},30000);return()=>{mounted=false;clearInterval(timer);window.removeEventListener('app-refresh',refresh);window.removeEventListener('mutation-committed',refresh);};},[]);
 return <div>
  {error&&<p role="alert" className="text-amber-200 text-sm">{error}</p>}
  {!chats&&!error&&<p>Sohbetler yükleniyor…</p>}
  {chats&&!chats.length&&<p className="py-3 text-sm text-periwinkle/60">Henüz kimseyle yazışmadın.</p>}
  {chats?.map(chat=><button key={chat.id} className="group-row" onClick={()=>window.dispatchEvent(new CustomEvent('open-contact',{detail:{id:chat.id}}))}><span className="feed-avatar" aria-hidden="true">{chat.name.slice(0,1).toLocaleUpperCase('tr')}</span><span className="flex-1 min-w-0"><span className="block font-medium text-[15px] truncate">{chat.name}</span><span className="block text-xs text-periwinkle/55 mt-1 truncate">{chat.preview}</span></span>{!!chat.unread&&<span aria-label={`${chat.unread} okunmamış mesaj`} className="unread-count">{chat.unread}</span>}</button>)}
  <button className="chat-friend-add" onClick={()=>window.dispatchEvent(new CustomEvent('open-connections'))}><UserPlus size={17}/>Arkadaş ekle</button>
 </div>;
}
