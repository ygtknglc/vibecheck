import {useEffect,useState} from 'react';
import {api} from '../sync/api';
type Job={name:string;last_success:number|null;last_error:string|null;attempts:number;overdue:boolean};
type Status={status:string;alerts:string[];remoteBackupConfigured:boolean;jobs:Job[];mail:{status:string;count:number}[];errors:{message:string;count:number}[]};
export function OperationsPanel(){
 const [open,setOpen]=useState(false),[data,setData]=useState<Status|null>(null),[error,setError]=useState('');
 useEffect(()=>{if(!open)return;let dead=false;const load=()=>void api<Status>('/api/operations').then(d=>{if(!dead){setData(d);setError('');}}).catch(e=>{if(!dead)setError(e.message);});load();const timer=setInterval(load,15000);return()=>{dead=true;clearInterval(timer);};},[open]);
 return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary className="font-bold cursor-pointer">Sistem durumu</summary><div className="space-y-3 mt-3 text-sm">{error&&<p role="alert">{error}</p>}{data&&<><p className={data.status==='ok'?'text-accent':'text-amber-200'}>{data.status==='ok'?'Arka plan işleri çalışıyor.':'Kontrol edilmesi gereken işler var.'}</p><p>Uzak yedek: {data.remoteBackupConfigured?'Yapılandırılmış; son yedek sonucunu aşağıda kontrol et.':'Henüz yapılandırılmadı.'}</p>{data.jobs.map(j=><div key={j.name} className="bg-white/5 rounded-xl p-3"><p>{j.name}{j.overdue?' · Gecikmiş':''}{j.last_error?' · Yeniden deneniyor':''}</p><p className="opacity-60 text-xs">Son başarı: {j.last_success?new Date(j.last_success).toLocaleString('tr-TR'):'Henüz tamamlanmadı'} · Başarısız deneme: {j.attempts}</p></div>)}<p>E-posta kuyruğu: {data.mail.map(m=>`${m.status}: ${m.count}`).join(' · ')||'Boş'}</p><p>Son 24 saat hata kaydı: {data.errors.reduce((n,e)=>n+e.count,0)}</p></>}</div></details>;
}
