import { useEffect } from 'react';
export function KeyboardDialogSupport(){
  useEffect(()=>{
    let active:HTMLElement|null=null;let previous:HTMLElement|null=null;let lastOutside=document.activeElement as HTMLElement|null;
    const focus=(event:FocusEvent)=>{const target=event.target;if(target instanceof HTMLElement&&!target.closest('[data-app-dialog]'))lastOutside=target;};const overflow=document.body.style.overflow;
    const update=()=>{
      const dialogs=[...document.querySelectorAll<HTMLElement>('[data-app-dialog]')].filter(node=>node.getClientRects().length).sort((a,b)=>(Number(getComputedStyle(a).zIndex)||0)-(Number(getComputedStyle(b).zIndex)||0));
      const top=dialogs.at(-1)||null;if(top===active)return;
      if(top){if(!active)previous=top.contains(document.activeElement)?lastOutside:document.activeElement as HTMLElement;active=top;document.body.style.overflow='hidden';const first=top.querySelector<HTMLElement>('input,textarea,select,button,[href]');if(!top.contains(document.activeElement))(first||top).focus();}
      else{active=null;document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus({preventScroll:true});previous=null;}
    };
    const key=(event:KeyboardEvent)=>{
      if(!active)return;
      if(event.key==='Escape'){const close=active.querySelector<HTMLElement>('[data-dialog-close]');if(close){event.preventDefault();close.click();}return;}
      if(event.key!=='Tab')return;
      const controls=[...active.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')].filter(node=>node.getClientRects().length);
      const first=controls[0],last=controls.at(-1);if(!first){event.preventDefault();active.focus();return;}
      if(event.shiftKey&&(document.activeElement===first||!active.contains(document.activeElement))){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!active.contains(document.activeElement))){event.preventDefault();first.focus();}
    };
    const observer=new MutationObserver(update);observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('keydown',key);document.addEventListener('focusin',focus);update();
    return()=>{observer.disconnect();document.removeEventListener('keydown',key);document.removeEventListener('focusin',focus);document.body.style.overflow=overflow;};
  },[]);return null;
}
