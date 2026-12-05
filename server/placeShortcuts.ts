import type {Express} from 'express';
import type Database from 'better-sqlite3';
import {mutation} from './mutations';
type Point={lat:number;lng:number;name?:string;address?:string};
type Shortcuts={recent:Point[];favorites:Point[]};
const key='place-shortcuts';
const same=(a:Point,b:Point)=>Math.abs(a.lat-b.lat)<0.00001&&Math.abs(a.lng-b.lng)<0.00001;
const read=(db:Database.Database,id:number):Shortcuts=>{const row=db.prepare('SELECT value FROM user_documents WHERE user_id=? AND key=?').get(id,key) as {value:string}|undefined;return row?JSON.parse(row.value):{recent:[],favorites:[]};};
const write=(db:Database.Database,id:number,data:Shortcuts)=>db.prepare('INSERT INTO user_documents(user_id,key,value,revision) VALUES (?,?,?,1) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,revision=revision+1').run(id,key,JSON.stringify(data));
export function rememberPlace(db:Database.Database,id:number,point:Point){const data=read(db,id);data.recent=[point,...data.recent.filter(p=>!same(p,point))].slice(0,10);write(db,id,data);}
export function installPlaceShortcuts(app:Express,db:Database.Database){
 app.get('/api/place-shortcuts',(_req,res)=>res.json(read(db,res.locals.user.id)));
 app.post('/api/place-shortcuts/favorite',mutation(db,(req,res)=>{
  const p=req.body?.point;if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180||typeof req.body.favorite!=='boolean'){res.status(400).json({error:'Geçerli bir yer seçin.'});return;}
  const point:Point={lat:p.lat,lng:p.lng,name:typeof p.name==='string'?p.name.slice(0,150):'',address:typeof p.address==='string'?p.address.slice(0,500):''};
  const data=db.transaction(()=>{const data=read(db,res.locals.user.id);data.favorites=data.favorites.filter(v=>!same(v,point));if(req.body.favorite)data.favorites.unshift(point);data.favorites=data.favorites.slice(0,20);write(db,res.locals.user.id,data);return data;})();res.json(data);
 }));
}
