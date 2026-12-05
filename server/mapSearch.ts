import type {Express} from 'express';
export type PlaceResult = {lat:number;lng:number;name:string;address:string};
export function mapResults(data:any):PlaceResult[]{
  if(!Array.isArray(data?.features))return [];
  return data.features.slice(0,5).flatMap((feature:any)=>{
    const [lng,lat]=feature?.geometry?.coordinates||[];const p=feature?.properties||{};
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return [];
    const address=[p.street && [p.street,p.housenumber].filter(Boolean).join(' '),p.district,p.city,p.state,p.country].filter((v,i,a)=>typeof v==='string'&&v&&a.indexOf(v)===i).join(', ').slice(0,500);
    return [{lat,lng,name:String(p.name||p.street||p.city||'Seçilen yer').slice(0,150),address}];
  });
}
export function installMapSearch(app:Express){
  const cache=new Map<string,{until:number;items:PlaceResult[]}>();const users=new Map<number,{count:number;until:number}>();let running=false;let lastCall=0;
  const lookup=async(path:string,params:URLSearchParams,userId:number)=>{
    const key=path+params.toString();const hit=cache.get(key);if(hit&&hit.until>Date.now())return hit.items;
    const now=Date.now();for(const [id,row]of users)if(row.until<now)users.delete(id);
    const limit=users.get(userId)||{count:0,until:now+60000};if(++limit.count>15)throw new Error('MAP_RATE');users.set(userId,limit);
    if(running||now-lastCall<1100)throw new Error('MAP_RATE');running=true;lastCall=now;
    try{
      const response=await fetch(`https://photon.komoot.io/${path}?${params}`,{headers:{'User-Agent':'VibeCheck/1.0 (local personal planning app)'},signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new Error('MAP_UNAVAILABLE');const items=mapResults(await response.json());
      if(cache.size>=200)cache.delete(cache.keys().next().value!);cache.set(key,{until:Date.now()+86400000,items});return items;
    }finally{running=false;}
  };
  for(const reverse of [false,true])app.post(reverse?'/api/maps/reverse':'/api/maps/search',async(req,res)=>{
    const query=req.body?.query;const lat=req.body?.lat,lng=req.body?.lng;
    if(reverse?(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180):(typeof query!=='string'||query.trim().length<3||query.length>180)){res.status(400).json({error:reverse?'Geçerli bir nokta seçin.':'Aramak için 3–180 karakter girin.'});return;}
    const params=new URLSearchParams(reverse?{lat:String(lat),lon:String(lng),limit:'1'}:{q:query.trim(),limit:'5'});
    try{res.json(await lookup(reverse?'reverse':'api',params,res.locals.user.id));}catch(e){const rate=e instanceof Error&&e.message==='MAP_RATE';res.status(rate?429:502).json({error:rate?'Biraz hızlı arama yaptın. Birkaç saniye sonra tekrar dene.':'Yer araması şu anda kullanılamıyor. Haritadan seçim yapabilir veya yeniden deneyebilirsin.'});}
  });
}
