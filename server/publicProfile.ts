import type {Express} from 'express';
import type Database from 'better-sqlite3';
import path from 'node:path';
import {mediaDirectory} from './media';
import {mutation} from './mutations';

export function readPublicProfile(db:Database.Database,id:number){
 const row=db.prepare("SELECT value,revision FROM user_documents WHERE user_id=? AND key='public-profile'").get(id) as {value:string;revision:number}|undefined;
 const value=row?JSON.parse(row.value):{};const photo=value.mediaId&&db.prepare('SELECT id FROM media_files WHERE id=? AND user_id=? AND deleted_at IS NULL').get(value.mediaId,id);
 return {bio:value.bio||'',photoUrl:photo?`/api/people/${id}/photo?v=${encodeURIComponent(value.mediaId)}`:null,revision:row?.revision||0};
}
export function installPublicProfile(app:Express,db:Database.Database){
 app.get('/api/account/appearance',(_req,res)=>res.json(readPublicProfile(db,res.locals.user.id)));
 app.post('/api/account/appearance',mutation(db,(req,res)=>{
  const {bio,mediaId,expectedRevision}=req.body||{};if(typeof bio!=='string'||bio.length>200||!Number.isSafeInteger(expectedRevision)){res.status(400).json({error:'Tanıtım en fazla 200 karakter olmalı.'});return;}
  const result=db.transaction(()=>{const current=readPublicProfile(db,res.locals.user.id);if(current.revision!==expectedRevision)return {status:409,error:'Profil başka bir yerde değişti. Yenileyip tekrar dene.'};
   const row=db.prepare("SELECT value FROM user_documents WHERE user_id=? AND key='public-profile'").get(res.locals.user.id) as {value:string}|undefined;const previous=row?JSON.parse(row.value):{};
   if(mediaId!==undefined&&mediaId!==null&&(typeof mediaId!=='string'||!db.prepare('SELECT id FROM media_files WHERE id=? AND user_id=? AND deleted_at IS NULL').get(mediaId,res.locals.user.id)))return {status:400,error:'Kendi hesabından yüklediğin bir fotoğraf seç.'};
   db.prepare("INSERT INTO user_documents(user_id,key,value,revision) VALUES (?,'public-profile',?,1) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,revision=revision+1").run(res.locals.user.id,JSON.stringify({bio:bio.trim(),mediaId:mediaId===undefined?previous.mediaId||null:mediaId}));return {value:readPublicProfile(db,res.locals.user.id)};
  })();if('error'in result){res.status(result.status).json({error:result.error});return;}res.json(result.value);
 }));
 app.get('/api/people/:id/photo',(req,res)=>{
  const id=Number(req.params.id);if(!Number.isSafeInteger(id)||db.prepare('SELECT 1 FROM user_blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)').get(res.locals.user.id,id,id,res.locals.user.id)||!db.prepare('SELECT id FROM users WHERE id=? AND deleted_at IS NULL').get(id)){res.status(404).json({error:'Fotoğraf bulunamadı.'});return;}
  const row=db.prepare("SELECT value FROM user_documents WHERE user_id=? AND key='public-profile'").get(id) as {value:string}|undefined;const mediaId=row?JSON.parse(row.value).mediaId:null;const file=mediaId?db.prepare('SELECT * FROM media_files WHERE id=? AND user_id=? AND deleted_at IS NULL').get(mediaId,id) as any:null;
  if(!file){res.status(404).json({error:'Fotoğraf bulunamadı.'});return;}res.setHeader('Cache-Control','private, no-store');res.type(file.mime);res.sendFile(path.join(mediaDirectory(),file.filename));
 });
}
