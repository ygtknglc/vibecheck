export function uploadPhoto(blob:Blob,progress:(value:number)=>void):Promise<{id:string;url:string}>{
  return new Promise((resolve,reject)=>{
    const request=new XMLHttpRequest();request.open('POST','/api/media');request.setRequestHeader('Content-Type',blob.type);request.timeout=60000;
    request.upload.onprogress=event=>{if(event.lengthComputable)progress(Math.round(event.loaded/event.total*100));};
    request.onload=()=>{let data:any;try{data=JSON.parse(request.responseText);}catch{reject(new Error('Fotoğraf yanıtı okunamadı.'));return;}if(request.status>=200&&request.status<300)resolve(data);else reject(new Error(data.error||'Fotoğraf yüklenemedi.'));};
    request.onerror=()=>reject(new Error('Bağlantı kesildi. Fotoğrafı tekrar seçip deneyebilirsin; aynı dosya ikinci kez depolanmaz.'));
    request.ontimeout=()=>reject(new Error('Yükleme süresi doldu. Aynı fotoğrafla tekrar deneyebilirsin.'));
    request.send(blob);
  });
}
