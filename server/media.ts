import {mutation} from './mutations';
import express from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
export function mediaDirectory(){return path.resolve(process.env.MEDIA_DIR||path.join(path.dirname(process.env.DB_PATH||'vibecheck.db'),'uploads'));}
export function installMedia(app:express.Express,db:Database.Database){
  db.exec(`CREATE TABLE IF NOT EXISTS media_files(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),hash TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,filename TEXT NOT NULL,created_at INTEGER NOT NULL,deleted_at INTEGER,UNIQUE(user_id,hash));`);
  const root=mediaDirectory();mkdirSync(root,{recursive:true});
  const purgeDeleted=()=>{for(const row of db.prepare('SELECT filename FROM media_files WHERE deleted_at IS NOT NULL').all() as {filename:string}[]){try{if(existsSync(path.join(root,row.filename)))unlinkSync(path.join(root,row.filename));}catch{console.error('Deleted media file cleanup failed.');}}};purgeDeleted();
  app.get('/api/media/usage',(_req,res)=>res.json(db.prepare('SELECT COALESCE(SUM(size),0) AS bytes,COUNT(*) AS files FROM media_files WHERE user_id = ? AND deleted_at IS NULL').get(res.locals.user.id)));
  app.post('/api/media',express.raw({type:['image/jpeg','image/png','image/webp'],limit:'8mb'}),(req,res,next)=>{
    const bytes=req.body;const mime=req.get('content-type')?.split(';')[0];
    const valid=Buffer.isBuffer(bytes)&&bytes.length>12&&((mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||(mime==='image/png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(mime==='image/webp'&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'));
    if(!valid){res.status(400).json({error:'Geçerli JPEG, PNG veya WebP dosyası seçin.'});return;}
    const digest=createHash('sha256').update(bytes).digest('hex');const previous:any=db.prepare('SELECT * FROM media_files WHERE user_id = ? AND hash = ?').get(res.locals.user.id,digest);
    if(previous&&!previous.deleted_at&&existsSync(path.join(root,previous.filename))){db.prepare('UPDATE media_files SET deleted_at = NULL WHERE id = ?').run(previous.id);res.json({id:previous.id,url:`/api/media/${previous.id}`});return;}
    const usage:any=db.prepare('SELECT COALESCE(SUM(size),0) AS size,COUNT(*) AS count FROM media_files WHERE user_id = ? AND deleted_at IS NULL').get(res.locals.user.id);
    if(usage.size+bytes.length>200*1024*1024||usage.count>=1000){res.status(413).json({error:'Hesap fotoğraf depolama sınırına ulaşıldı (200 MB / 1000 fotoğraf).'});return;}
    if(previous?.deleted_at&&existsSync(path.join(root,previous.filename))){try{unlinkSync(path.join(root,previous.filename));}catch{res.status(503).json({error:'Eski dosya temizlenemedi. Daha sonra tekrar deneyin.'});return;}}
    const id=previous?.deleted_at?randomUUID():previous?.id||randomUUID();const filename=`${id}.${mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg'}`;const file=path.join(root,filename);
    try{writeFileSync(file,bytes,{flag:'wx'});if(previous)db.prepare('UPDATE media_files SET id = ?,deleted_at = NULL,filename = ?,size = ?,mime = ? WHERE id = ?').run(id,filename,bytes.length,mime,previous.id);else db.prepare('INSERT INTO media_files(id,user_id,hash,mime,size,filename,created_at) VALUES (?,?,?,?,?,?,?)').run(id,res.locals.user.id,digest,mime,bytes.length,filename,Date.now());res.status(201).json({id,url:`/api/media/${id}`});}
    catch(error){if(!previous)try{unlinkSync(file);}catch{}next(error);}
  });
  const removeReferences=(userId:number,url:string)=>{
      const row:any=db.prepare("SELECT value FROM user_documents WHERE user_id = ? AND key = 'memories'").get(userId);
      if(row){const albums=JSON.parse(row.value);if(Array.isArray(albums)){const clean=albums.map((m:any)=>{const photos=Array.isArray(m.photos)?m.photos.filter((p:string)=>p!==url):[];return {...m,photos,coverImage:m.coverImage===url?(photos[0]||''):m.coverImage};});db.prepare("UPDATE user_documents SET value = ?,revision = revision+1 WHERE user_id = ? AND key = 'memories'").run(JSON.stringify(clean),userId);}}
      for(const post of db.prepare('SELECT id,data FROM social_posts WHERE author_id = ?').all(userId) as {id:string;data:string}[]){const data=JSON.parse(post.data);if(data.kind!=='memory')continue;const m=data.memory;const photos=(m.photos||[]).filter((p:string)=>p!==url);if(photos.length!==(m.photos||[]).length||m.coverImage===url){data.memory={...m,photos,coverImage:m.coverImage===url?(photos[0]||''):m.coverImage};db.prepare('UPDATE social_posts SET data = ?,revision = revision+1 WHERE id = ?').run(JSON.stringify(data),post.id);}}
  };
  app.post('/api/media/embedded/delete',mutation(db,(req,res)=>{
    const {memoryId,photo}=req.body||{};
    const row:any=db.prepare("SELECT value FROM user_documents WHERE user_id = ? AND key = 'memories'").get(res.locals.user.id);
    const albums=row?JSON.parse(row.value):[];
    if(typeof photo!=='string'||!photo.startsWith('data:image/')||!Array.isArray(albums)||!albums.some((m:any)=>m.id===memoryId&&m.photos?.includes(photo))){res.status(404).json({error:'Fotoğraf bulunamadı.'});return;}
    db.transaction(()=>removeReferences(res.locals.user.id,photo))();res.json({success:true});
  }));
  app.post('/api/media/:id/delete',mutation(db,(req,res)=>{
    const file:any=db.prepare('SELECT * FROM media_files WHERE id = ? AND user_id = ?').get(req.params.id,res.locals.user.id);
    if(!file){res.status(404).json({error:'Fotoğraf bulunamadı.'});return;}
    const url=`/api/media/${file.id}`;
    db.transaction(()=>{
      removeReferences(res.locals.user.id,url);
      db.prepare('UPDATE media_files SET deleted_at = ? WHERE id = ?').run(Date.now(),file.id);
    })();
    res.once('finish',purgeDeleted);res.json({success:true});
  }));
  app.get('/api/media/:id',(req,res)=>{
    const file:any=db.prepare('SELECT * FROM media_files WHERE id = ? AND user_id = ? AND deleted_at IS NULL').get(req.params.id,res.locals.user.id);
    if(!file){res.status(404).json({error:'Fotoğraf bulunamadı.'});return;}
    res.setHeader('Cache-Control','private, no-store');res.type(file.mime);res.sendFile(path.join(root,file.filename));
  });
}
