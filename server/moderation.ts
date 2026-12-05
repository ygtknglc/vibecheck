import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { mutation } from './mutations';
import { notify } from './notifications';
export function isModerator(user:any){return !!user?.emailVerified&&(process.env.ADMIN_EMAILS||'').split(',').map(email=>email.trim().toLowerCase()).filter(Boolean).includes(user.email.toLowerCase());}
export function installModeration(app:Express,db:Database.Database){
  app.get('/api/moderation/reports',(_req,res)=>{
    if(!isModerator(res.locals.user)){res.status(403).json({error:'İnceleme yetkiniz yok.'});return;}
    const rows:any[]=db.prepare("SELECT r.*,p.data,p.deleted_at,p.revision AS postRevision,u.name AS reporter FROM content_reports r JOIN social_posts p ON p.id=r.post_id JOIN users u ON u.id=r.user_id WHERE r.status = 'pending' ORDER BY r.created_at LIMIT 50").all();
    const safety:any[]=db.prepare("SELECT r.*,u.name AS reporter FROM safety_reports r JOIN users u ON u.id=r.user_id WHERE status='pending' ORDER BY created_at LIMIT 50").all();
    res.json([...rows.map(row=>({...row,post:JSON.parse(row.data)})),...safety.map(row=>({...row,post:{activity:`${row.target_type==='event'?'Etkinlik':'Özel mesaj'}: ${JSON.parse(row.evidence).title||JSON.parse(row.evidence).text}`,description:JSON.parse(row.evidence).description}}))].sort((a,b)=>a.created_at-b.created_at).slice(0,50));
  });
  app.post('/api/moderation/reports/:id/resolve',mutation(db,(req,res)=>{
    if(!isModerator(res.locals.user)){res.status(403).json({error:'İnceleme yetkiniz yok.'});return;}
    const report:any=db.prepare("SELECT * FROM content_reports WHERE id = ? AND status = 'pending'").get(req.params.id);
    if(!report){
      const safety:any=db.prepare("SELECT * FROM safety_reports WHERE id=? AND status='pending'").get(req.params.id);if(!safety){res.status(404).json({error:'Bekleyen bildirim bulunamadı.'});return;}
      const action=req.body?.action;if(!['dismiss','remove'].includes(action)){res.status(400).json({error:'Geçersiz karar.'});return;}
      if(action==='remove'&&safety.target_type==='event'){
        const event:any=db.prepare('SELECT revision,title FROM community_events WHERE id=?').get(safety.target_id);if(!event||event.revision!==JSON.parse(safety.evidence).revision){res.status(409).json({error:'Etkinlik değişti. Yeniden bildirilmiş güncel içeriği inceleyin.'});return;}
        db.prepare("UPDATE community_events SET status='cancelled',revision=revision+1 WHERE id=?").run(safety.target_id);db.prepare('UPDATE social_posts SET deleted_at=?,revision=revision+1 WHERE id IN (SELECT post_id FROM event_announcements WHERE event_id=?)').run(Date.now(),safety.target_id);
        for(const a of db.prepare("SELECT user_id FROM event_attendance WHERE event_id=? AND status='going'").all(safety.target_id) as any[])notify(db,a.user_id,'event',`${event.title}: etkinlik kaldırıldı.`,`event-moderated:${safety.id}`);
      }else if(action==='remove'&&safety.target_type==='message')db.prepare('UPDATE direct_messages SET text=? WHERE id=?').run('[Mesaj inceleme sonucunda kaldırıldı]',safety.target_id);
      db.prepare('UPDATE safety_reports SET status=? WHERE id=?').run(action==='remove'?'removed':'dismissed',safety.id);notify(db,safety.user_id,'moderation','Bildirimin incelendi.',`safety:${safety.id}`);res.json({success:true});return;
    }
    const action=req.body?.action;if(!['dismiss','remove'].includes(action)){res.status(400).json({error:'Geçersiz karar.'});return;}
    if(action==='remove'){
      const post:any=db.prepare('SELECT revision FROM social_posts WHERE id = ?').get(report.post_id);
      if(req.body?.postRevision!==post.revision){res.status(409).json({error:'İçerik değişti. Güncel sürümü inceleyin.'});return;}
      db.prepare('UPDATE social_posts SET deleted_at = ?,moderation_removed = 1,revision = revision + 1 WHERE id = ?').run(Date.now(),report.post_id);
    }
    db.prepare('UPDATE content_reports SET status = ? WHERE id = ?').run(action==='remove'?'removed':'dismissed',report.id);
    notify(db,report.user_id,'moderation','İçerik bildirimin incelendi.',`report:${report.id}`);res.json({success:true});
  }));
}
