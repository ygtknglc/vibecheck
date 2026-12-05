import {useEffect,useState} from 'react';
import {Users} from 'lucide-react';
export function GroupAvatar({group,large=false}:{group:{id:string;name:string;photoUrl?:string|null};large?:boolean}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[group.photoUrl]);
 const hue=[...group.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%360;
 return <span className={`group-avatar-photo ${large?'is-large':''}`} style={{background:`hsl(${hue} 48% 78%)`,color:`hsl(${hue} 40% 24%)`}} aria-hidden="true">{group.photoUrl&&!failed?<img src={group.photoUrl} alt="" onError={()=>setFailed(true)}/>:<><span className="avatar-orbit"/><Users size={large?38:23} strokeWidth={1.6}/></>}</span>;
}
