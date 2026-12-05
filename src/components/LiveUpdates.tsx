import {useEffect} from 'react';
export function LiveUpdates(){
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    const refresh=()=>{if(timer)return;timer=setTimeout(()=>{timer=undefined;window.dispatchEvent(new Event('app-refresh'));},80);};
    const stream=new EventSource('/api/live');
    stream.addEventListener('refresh',refresh);
    stream.addEventListener('expired',()=>{stream.close();window.dispatchEvent(new Event('session-expired'));});
    const visible=()=>{if(!document.hidden)refresh();};
    window.addEventListener('online',refresh);document.addEventListener('visibilitychange',visible);
    return()=>{stream.close();clearTimeout(timer);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',visible);};
  },[]);
  return null;
}
